const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const make = (max, message) => rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MIN * 60 * 1000,
  limit: max,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { message, code: 'RATE_LIMITED' } },
});

module.exports = {
  apiLimiter: make(env.RATE_LIMIT_MAX, 'Too many requests. Please slow down.'),
  authLimiter: make(env.AUTH_RATE_LIMIT_MAX, 'Too many authentication attempts. Try again in a few minutes.'),
};
