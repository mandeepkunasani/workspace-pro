const env = require('../config/env');
const auth = require('../services/auth.service');
const plans = require('../services/plan.service');
const { publicUser } = require('../utils/helpers');
const { sha256 } = require('../utils/crypto');

const COOKIE = 'wsp_rt';
const cookieOpts = () => ({
  httpOnly: true, secure: env.COOKIE_SECURE, sameSite: env.COOKIE_SAMESITE, path: '/api/auth',
  maxAge: env.REFRESH_TOKEN_TTL_DAYS * 864e5,
});
const meta = (req) => ({ userAgent: req.get('user-agent'), ip: req.ip });

const respondWithSession = async (res, { user, accessToken, refreshToken }, status = 200) => {
  res.cookie(COOKIE, refreshToken, cookieOpts());
  const plan = await plans.getEffectivePlan(user.id);
  res.status(status).json({ accessToken, user: { ...publicUser(user), plan: { code: plan.code, name: plan.name } } });
};

module.exports = {
  COOKIE,
  config: (_req, res) => res.json({ googleClientId: env.GOOGLE_CLIENT_ID || null, paymentsEnabled: env.paymentsEnabled, razorpayKeyId: env.RAZORPAY_KEY_ID || null }),
  signup: async (req, res) => respondWithSession(res, await auth.signup(req.body, meta(req)), 201),
  login: async (req, res) => respondWithSession(res, await auth.login(req.body, meta(req))),
  google: async (req, res) => respondWithSession(res, await auth.googleLogin(req.body.credential, meta(req))),
  refresh: async (req, res) => {
    try {
      await respondWithSession(res, await auth.refresh(req.cookies?.[COOKIE], meta(req)));
    } catch (e) {
      res.clearCookie(COOKIE, { ...cookieOpts(), maxAge: undefined });
      throw e;
    }
  },
  logout: async (req, res) => {
    await auth.logout(req.cookies?.[COOKIE]);
    res.clearCookie(COOKIE, { ...cookieOpts(), maxAge: undefined });
    res.json({ ok: true });
  },
  me: async (req, res) => {
    const plan = await plans.getEffectivePlan(req.user.id);
    res.json({ user: { ...publicUser(req.user), plan: { code: plan.code, name: plan.name } } });
  },
  verifyEmail: async (req, res) => res.json({ user: publicUser(await auth.verifyEmail(req.body.token)) }),
  resendVerification: async (req, res) => { await auth.resendVerification(req.user); res.json({ ok: true }); },
  forgotPassword: async (req, res) => {
    await auth.forgotPassword(req.body.email);
    res.json({ ok: true, message: 'If an account exists for that email, a reset link is on its way.' });
  },
  resetPassword: async (req, res) => { await auth.resetPassword(req.body.token, req.body.password); res.json({ ok: true }); },

  updateProfile: async (req, res) => res.json({ user: publicUser(await auth.updateProfile(req.user.id, req.body)) }),
  changePassword: async (req, res) => {
    await auth.changePassword(req.user, req.body.currentPassword, req.body.newPassword, req.cookies?.[COOKIE]);
    res.json({ ok: true });
  },
  sessions: async (req, res) => {
    const current = req.cookies?.[COOKIE] ? sha256(req.cookies[COOKIE]) : null;
    const list = await auth.listSessions(req.user.id);
    res.json({ items: list.map(({ refreshTokenHash, ...s }) => ({ ...s, current: refreshTokenHash === current })) });
  },
  revokeSession: async (req, res) => { await auth.revokeSession(req.user.id, req.params.id); res.json({ ok: true }); },
};
