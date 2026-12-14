const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { randomToken, sha256 } = require('../utils/crypto');
const email = require('./email.service');
const realtime = require('./realtime');

const BCRYPT_ROUNDS = env.isTest ? 4 : 12;
const ROTATION_GRACE_MS = 30 * 1000;
const googleClient = new OAuth2Client();
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', BCRYPT_ROUNDS);

const hashPassword = (pw) => bcrypt.hash(pw, BCRYPT_ROUNDS);

const signAccessToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES_IN, algorithm: 'HS256' });

const createSession = async (user, meta = {}) => {
  const refreshToken = randomToken(48);
  await prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: sha256(refreshToken),
      userAgent: meta.userAgent?.slice(0, 300),
      ipAddress: meta.ip,
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 864e5),
    },
  });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return { accessToken: signAccessToken(user), refreshToken };
};

const issueToken = async (userId, type, ttlMs) => {
  const raw = randomToken(32);
  // Only one live token of each type per user
  await prisma.verificationToken.deleteMany({ where: { userId, type, usedAt: null } });
  await prisma.verificationToken.create({ data: { userId, type, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + ttlMs) } });
  return raw;
};

const consumeToken = async (raw, type) => {
  const record = await prisma.verificationToken.findUnique({ where: { tokenHash: sha256(String(raw)) }, include: { user: true } });
  if (!record || record.type !== type || record.usedAt || record.expiresAt < new Date()) {
    throw AppError.badRequest('This link is invalid or has expired', 'TOKEN_INVALID');
  }
  const { count } = await prisma.verificationToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
  if (count === 0) throw AppError.badRequest('This link has already been used', 'TOKEN_INVALID');
  return record.user;
};

const signup = async ({ name, email: rawEmail, password }, meta) => {
  const emailAddr = rawEmail.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: emailAddr } });
  if (existing) throw AppError.conflict('An account with this email already exists', 'EMAIL_TAKEN');
  const user = await prisma.user.create({ data: { name, email: emailAddr, passwordHash: await hashPassword(password) } });
  const token = await issueToken(user.id, 'EMAIL_VERIFY', 24 * 36e5);
  await email.sendVerification(user, token);
  return { user, ...(await createSession(user, meta)) };
};

const login = async ({ email: rawEmail, password }, meta) => {
  const user = await prisma.user.findUnique({ where: { email: rawEmail.toLowerCase() } });
  // Same error for unknown email and wrong password to avoid account enumeration
  const invalid = AppError.unauthorized('Incorrect email or password', 'INVALID_CREDENTIALS');
  if (!user) { await bcrypt.compare(password, DUMMY_HASH); throw invalid; }
  if (!user.passwordHash) throw AppError.badRequest('This account uses Google sign-in. Continue with Google or reset your password.', 'USE_GOOGLE');
  if (!(await bcrypt.compare(password, user.passwordHash))) throw invalid;
  if (user.isBlocked) throw AppError.forbidden('Your account has been blocked. Contact support.', 'ACCOUNT_BLOCKED');
  return { user, ...(await createSession(user, meta)) };
};

const googleLogin = async (credential, meta, verifier = (c) => googleClient.verifyIdToken({ idToken: c, audience: env.GOOGLE_CLIENT_ID })) => {
  if (!env.GOOGLE_CLIENT_ID) throw AppError.unavailable('Google sign-in is not configured', 'GOOGLE_DISABLED');
  let payload;
  try {
    payload = (await verifier(credential)).getPayload();
  } catch {
    throw AppError.unauthorized('Google sign-in failed. Please try again.', 'GOOGLE_INVALID');
  }
  if (!payload?.email || !payload.email_verified) throw AppError.unauthorized('Your Google email is not verified', 'GOOGLE_INVALID');
  const emailAddr = payload.email.toLowerCase();
  let user = await prisma.user.findFirst({ where: { OR: [{ googleId: payload.sub }, { email: emailAddr }] } });
  if (user) {
    if (user.isBlocked) throw AppError.forbidden('Your account has been blocked. Contact support.', 'ACCOUNT_BLOCKED');
    user = await prisma.user.update({
      where: { id: user.id },
      data: { googleId: payload.sub, emailVerified: true, avatarUrl: user.avatarUrl || payload.picture || null },
    });
  } else {
    user = await prisma.user.create({
      data: { email: emailAddr, name: payload.name || emailAddr.split('@')[0], googleId: payload.sub, avatarUrl: payload.picture, emailVerified: true },
    });
  }
  return { user, ...(await createSession(user, meta)) };
};

const refresh = async (rawToken, meta) => {
  if (!rawToken) throw AppError.unauthorized('No refresh token', 'REFRESH_INVALID');
  const session = await prisma.session.findUnique({ where: { refreshTokenHash: sha256(rawToken) }, include: { user: true } });
  if (!session) throw AppError.unauthorized('Session not found', 'REFRESH_INVALID');
  if (session.revokedAt) {
    // A rotated token being replayed long after rotation signals theft: kill every session.
    if (Date.now() - session.revokedAt.getTime() > ROTATION_GRACE_MS) {
      await prisma.session.updateMany({ where: { userId: session.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    throw AppError.unauthorized('Session expired', 'REFRESH_INVALID');
  }
  if (session.expiresAt < new Date()) throw AppError.unauthorized('Session expired', 'REFRESH_INVALID');
  if (session.user.isBlocked) throw AppError.forbidden('Your account has been blocked. Contact support.', 'ACCOUNT_BLOCKED');

  const { count } = await prisma.session.updateMany({ where: { id: session.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (count === 0) throw AppError.unauthorized('Session expired', 'REFRESH_INVALID');
  return { user: session.user, ...(await createSession(session.user, meta)) };
};

const logout = async (rawToken) => {
  if (!rawToken) return;
  await prisma.session.updateMany({ where: { refreshTokenHash: sha256(rawToken), revokedAt: null }, data: { revokedAt: new Date() } });
};

const revokeAllSessions = async (userId) => {
  await prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await realtime.disconnectUser(userId);
};

const verifyEmail = async (token) => {
  const user = await consumeToken(token, 'EMAIL_VERIFY');
  return prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
};

const resendVerification = async (user) => {
  if (user.emailVerified) throw AppError.badRequest('Email is already verified');
  const token = await issueToken(user.id, 'EMAIL_VERIFY', 24 * 36e5);
  await email.sendVerification(user, token);
};

const forgotPassword = async (rawEmail) => {
  const user = await prisma.user.findUnique({ where: { email: rawEmail.toLowerCase() } });
  if (!user || user.isBlocked) return; // respond identically either way
  const token = await issueToken(user.id, 'PASSWORD_RESET', 36e5);
  await email.sendPasswordReset(user, token);
};

const resetPassword = async (token, password) => {
  const user = await consumeToken(token, 'PASSWORD_RESET');
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password), emailVerified: true } });
  await revokeAllSessions(user.id);
};

const changePassword = async (user, currentPassword, newPassword, currentRefreshToken) => {
  if (user.passwordHash && !(await bcrypt.compare(currentPassword || '', user.passwordHash))) {
    throw AppError.badRequest('Current password is incorrect', 'INVALID_CREDENTIALS');
  }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword) } });
  // Sign out every other device
  const keep = currentRefreshToken ? sha256(currentRefreshToken) : null;
  await prisma.session.updateMany({ where: { userId: user.id, revokedAt: null, ...(keep ? { NOT: { refreshTokenHash: keep } } : {}) }, data: { revokedAt: new Date() } });
};

const updateProfile = (userId, data) => prisma.user.update({ where: { id: userId }, data });

const listSessions = (userId) => prisma.session.findMany({
  where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
  select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true, refreshTokenHash: true },
  orderBy: { createdAt: 'desc' },
});

const revokeSession = (userId, sessionId) =>
  prisma.session.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: new Date() } });

module.exports = {
  hashPassword, signAccessToken, signup, login, googleLogin, refresh, logout, revokeAllSessions,
  verifyEmail, resendVerification, forgotPassword, resetPassword, changePassword, updateProfile, listSessions, revokeSession,
};
