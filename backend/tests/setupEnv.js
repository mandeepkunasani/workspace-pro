// Runs before every test file (jest "setupFiles"). Uses a separate database.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/workspace_pro_test';
process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-test-secret-test-secret';
process.env.RAZORPAY_KEY_ID = 'rzp_test_dummykey';
process.env.RAZORPAY_KEY_SECRET = 'test_key_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret';
process.env.GOOGLE_CLIENT_ID = 'test-google-client.apps.googleusercontent.com';
process.env.RATE_LIMIT_MAX = '100000';
process.env.AUTH_RATE_LIMIT_MAX = '100000';
process.env.UPLOAD_DIR = require('path').join(require('os').tmpdir(), 'wsp-test-uploads');
process.env.SMTP_HOST = '';
