const http = require('http');
const env = require('./config/env');
const prisma = require('./config/prisma');
const createApp = require('./app');
const initSockets = require('./sockets');

const app = createApp();
const server = http.createServer(app);
initSockets(server);

server.listen(env.PORT, () => {
  console.log(`WorkSpace Pro API listening on :${env.PORT} (${env.NODE_ENV})`);
  if (!env.paymentsEnabled) console.warn('[billing] Razorpay keys not set — checkout is disabled.');
  if (!env.RAZORPAY_WEBHOOK_SECRET) console.warn('[billing] RAZORPAY_WEBHOOK_SECRET not set — webhooks will be rejected.');
});

const shutdown = async (signal) => {
  console.log(`${signal} received, shutting down`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = server;
