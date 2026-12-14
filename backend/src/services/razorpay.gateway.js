// All Razorpay API access goes through this object so it can be swapped/mocked in tests.
const Razorpay = require('razorpay');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { hmacSha256, safeEqual } = require('../utils/crypto');

let client = null;
const rzp = () => {
  if (!env.paymentsEnabled) throw AppError.unavailable('Payments are not configured on this server', 'PAYMENTS_DISABLED');
  client ||= new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
  return client;
};

const wrap = async (fn) => {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AppError) throw e;
    const msg = e?.error?.description || e?.message || 'Payment gateway error';
    throw new AppError(502, `Razorpay: ${msg}`, 'GATEWAY_ERROR');
  }
};

const gateway = {
  createPlan: ({ period, amount, currency, name, description }) =>
    wrap(() => rzp().plans.create({ period, interval: 1, item: { name, amount, currency, description } })),
  createSubscription: ({ planId, totalCount, notes }) =>
    wrap(() => rzp().subscriptions.create({ plan_id: planId, total_count: totalCount, customer_notify: 1, notes })),
  fetchSubscription: (id) => wrap(() => rzp().subscriptions.fetch(id)),
  cancelSubscription: (id, atCycleEnd) => wrap(() => rzp().subscriptions.cancel(id, atCycleEnd)),
  updateSubscription: (id, params) => wrap(() => rzp().subscriptions.update(id, params)),
  cancelScheduledChanges: (id) => wrap(() => rzp().subscriptions.cancelScheduledChanges(id)),
  fetchPayment: (id) => wrap(() => rzp().payments.fetch(id)),

  // Checkout signature for subscriptions: HMAC_SHA256(payment_id + "|" + subscription_id, key_secret)
  verifyPaymentSignature: ({ paymentId, subscriptionId, signature }) =>
    Boolean(env.RAZORPAY_KEY_SECRET) && safeEqual(hmacSha256(env.RAZORPAY_KEY_SECRET, `${paymentId}|${subscriptionId}`), String(signature)),
  // Webhook signature: HMAC_SHA256(raw request body, webhook_secret)
  verifyWebhookSignature: (rawBody, signature) =>
    Boolean(env.RAZORPAY_WEBHOOK_SECRET) && safeEqual(hmacSha256(env.RAZORPAY_WEBHOOK_SECRET, rawBody), String(signature || '')),
};

module.exports = gateway;
