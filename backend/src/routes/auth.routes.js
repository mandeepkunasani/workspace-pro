const router = require('express').Router();
const c = require('../controllers/auth.controller');
const v = require('../validators/auth.validators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { z } = require('zod');

router.post('/signup', authLimiter, validate({ body: v.signup }), c.signup);
router.post('/login', authLimiter, validate({ body: v.login }), c.login);
router.post('/google', authLimiter, validate({ body: v.google }), c.google);
router.post('/refresh', c.refresh);
router.post('/logout', c.logout);
router.get('/me', requireAuth, c.me);
router.post('/verify-email', authLimiter, validate({ body: v.token }), c.verifyEmail);
router.post('/resend-verification', authLimiter, requireAuth, c.resendVerification);
router.post('/forgot-password', authLimiter, validate({ body: v.forgot }), c.forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: v.reset }), c.resetPassword);

const users = require('express').Router();
users.use(requireAuth);
users.patch('/me', validate({ body: v.profile }), c.updateProfile);
users.post('/me/password', authLimiter, validate({ body: v.changePassword }), c.changePassword);
users.get('/me/sessions', c.sessions);
users.delete('/me/sessions/:id', validate({ params: z.object({ id: z.uuid() }) }), c.revokeSession);

module.exports = { authRouter: router, usersRouter: users };
