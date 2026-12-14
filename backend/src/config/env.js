require('dotenv').config({ quiet: true });

const bool = (v, d = false) => (v === undefined ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));
const int = (v, d) => (v === undefined || v === '' ? d : parseInt(v, 10));

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: int(process.env.PORT, 5000),
  DATABASE_URL: process.env.DATABASE_URL,
  CLIENT_URL: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  CORS_ORIGINS: (process.env.CORS_ORIGINS || process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),

  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  REFRESH_TOKEN_TTL_DAYS: int(process.env.REFRESH_TOKEN_TTL_DAYS, 30),
  COOKIE_SECURE: bool(process.env.COOKIE_SECURE, process.env.NODE_ENV === 'production'),
  COOKIE_SAMESITE: process.env.COOKIE_SAMESITE || 'lax',

  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',

  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: int(process.env.SMTP_PORT, 587),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_SECURE: bool(process.env.SMTP_SECURE, false),
  EMAIL_FROM: process.env.EMAIL_FROM || 'WorkSpace Pro <no-reply@workspacepro.local>',

  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || '',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || '',
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || '',

  UPLOAD_DIR: process.env.UPLOAD_DIR || 'uploads',
  MAX_UPLOAD_MB: int(process.env.MAX_UPLOAD_MB, 10),

  RATE_LIMIT_WINDOW_MIN: int(process.env.RATE_LIMIT_WINDOW_MIN, 15),
  RATE_LIMIT_MAX: int(process.env.RATE_LIMIT_MAX, 500),
  AUTH_RATE_LIMIT_MAX: int(process.env.AUTH_RATE_LIMIT_MAX, 30),
  TRUST_PROXY: int(process.env.TRUST_PROXY, 1),

  COMPANY_NAME: process.env.COMPANY_NAME || 'WorkSpace Pro',
  COMPANY_ADDRESS: process.env.COMPANY_ADDRESS || 'Chennai, Tamil Nadu, India',
  COMPANY_GSTIN: process.env.COMPANY_GSTIN || '',
};

env.isProd = env.NODE_ENV === 'production';
env.isTest = env.NODE_ENV === 'test';
env.paymentsEnabled = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

const required = ['DATABASE_URL', 'JWT_ACCESS_SECRET'];
const missing = required.filter((k) => !env[k]);
if (missing.length) {
  throw new Error(`Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env.`);
}
if (env.isProd && env.JWT_ACCESS_SECRET.length < 32) {
  throw new Error('JWT_ACCESS_SECRET must be at least 32 characters in production.');
}

module.exports = env;
