const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

const verifyAccessToken = (token) => jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });

// Loads the user on every request so blocks and role changes take effect immediately.
const requireAuth = async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw AppError.unauthorized();
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (e) {
    throw AppError.unauthorized(e.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid access token', 'TOKEN_INVALID');
  }
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) throw AppError.unauthorized('Account not found', 'TOKEN_INVALID');
  if (user.isBlocked) throw AppError.forbidden('Your account has been blocked. Contact support.', 'ACCOUNT_BLOCKED');
  req.user = user;
  next();
};

const requireAdmin = (req, _res, next) => {
  if (!req.user || req.user.role !== 'ADMIN') throw AppError.forbidden('Administrator access required');
  next();
};

const requireVerified = (req, _res, next) => {
  if (!req.user.emailVerified) throw AppError.forbidden('Please verify your email address first', 'EMAIL_NOT_VERIFIED');
  next();
};

module.exports = { requireAuth, requireAdmin, requireVerified, verifyAccessToken };
