const crypto = require('crypto');

const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('base64url');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hmacSha256 = (secret, payload) => crypto.createHmac('sha256', secret).update(payload).digest('hex');

// Constant-time comparison of two hex/utf8 strings
const safeEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
};

module.exports = { randomToken, sha256, hmacSha256, safeEqual };
