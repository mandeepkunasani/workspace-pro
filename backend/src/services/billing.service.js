const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { sha256 } = require('../utils/crypto');
const gateway = require('./razorpay.gateway');
const plans = require('./plan.service');
const invoices = require('./invoice.service');
const notifications = require('./notification.service');
const email = require('./email.service');

const TOTAL_COUNT = { MONTHLY: 120, YEARLY: 10 }; // max billing cycles before the subscription completes
const fromUnix = (s) => (s ? new Date(s * 1000) : null);
const monthlyEquivalent = (plan, cycle) => (cycle === 'YEARLY' ? plan.priceYearly / 12 : plan.priceMonthly);
const rzpPlanId = (plan, cycle) => (cycle === 'YEARLY' ? plan.razorpayPlanIdYearly : plan.razorpayPlanIdMonthly);

const RZP_STATUS = {
  created: 'CREATED', authenticated: 'CREATED', active: 'ACTIVE', pending: 'PENDING', halted: 'HALTED',
  cancelled: 'CANCELLED', completed: 'COMPLETED', expired: 'EXPIRED', paused: 'HALTED',
};
const PAYMENT_STATUS = { created: 'CREATED', authorized: 'AUTHORIZED', captured: 'CAPTURED', failed: 'FAILED', refunded: 'REFUNDED' };

const findPlanByRazorpayId = (planId) =>
  planId ? prisma.plan.findFirst({ where: { OR: [{ razorpayPlanIdMonthly: planId }, { razorpayPlanIdYearly: planId }] } }) : null;

// ───────────────────────── Overview ─────────────────────────

const overview = async (userId) => {
  const [usage, subscription, recentPayments, catalogue] = await Promise.all([
    plans.usage(userId),
    plans.getActiveSubscription(userId),
    prisma.paymentTransaction.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 5 }),
    plans.listPlans(),
  ]);
  const pendingPlan = subscription?.pendingPlanId ? await prisma.plan.findUnique({ where: { id: subscription.pendingPlanId } }) : null;
  return {
    paymentsEnabled: env.paymentsEnabled, keyId: env.RAZORPAY_KEY_ID || null,
    plan: usage.plan, usage, subscription: subscription ? { ...subscription, pendingPlan } : null, recentPayments, plans: catalogue,
  };
};

// ───────────────────────── Checkout ─────────────────────────

const startCheckout = async (user, { planCode, billingCycle }) => {
  if (!env.paymentsEnabled) throw AppError.unavailable('Payments are not configured on this server', 'PAYMENTS_DISABLED');
  if (!user.emailVerified) throw AppError.forbidden('Verify your email address before subscribing', 'EMAIL_NOT_VERIFIED');
  const plan = await plans.getPlanByCode(planCode);
  if (!plan.isActive) throw AppError.badRequest('This plan is not available');
  if (plan.code === 'FREE') throw AppError.badRequest('The Free plan does not need checkout');
  const planId = rzpPlanId(plan, billingCycle);
  if (!planId) throw AppError.unavailable('This plan has not been synced with Razorpay yet. An administrator must run the plan sync.', 'PLAN_NOT_SYNCED');

  const current = await plans.getActiveSubscription(user.id);
  if (current && current.planId === plan.id && current.billingCycle === billingCycle && !current.cancelAtPeriodEnd) {
    throw AppError.conflict('You are already on this plan', 'ALREADY_SUBSCRIBED');
  }
  if (current && monthlyEquivalent(plan, billingCycle) < monthlyEquivalent(current.plan, current.billingCycle) && !current.cancelAtPeriodEnd) {
    throw AppError.badRequest('Use "change plan" to schedule a downgrade at the end of your billing period', 'USE_CHANGE_PLAN');
  }

  // Abandon earlier checkouts that never completed
  await prisma.subscription.updateMany({ where: { userId: user.id, status: 'CREATED' }, data: { status: 'EXPIRED' } });

  const rzpSub = await gateway.createSubscription({
    planId, totalCount: TOTAL_COUNT[billingCycle], notes: { userId: user.id, planCode, billingCycle },
  });
  const subscription = await prisma.subscription.create({
    data: { userId: user.id, planId: plan.id, billingCycle, status: 'CREATED', razorpaySubscriptionId: rzpSub.id },
  });
  return {
    subscriptionId: subscription.id, razorpaySubscriptionId: rzpSub.id, keyId: env.RAZORPAY_KEY_ID,
    amount: billingCycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly, currency: plan.currency,
    planName: plan.name, billingCycle, prefill: { name: user.name, email: user.email },
  };
};

// Record a payment against a subscription (idempotent on razorpay payment id) and issue an invoice when captured.
const recordPayment = async (subscription, payment) => {
  const status = PAYMENT_STATUS[payment.status] || 'CREATED';
  const data = {
    userId: subscription.userId, subscriptionId: subscription.id, razorpayPaymentId: payment.id,
    razorpayOrderId: payment.order_id || null, razorpaySubscriptionId: subscription.razorpaySubscriptionId,
    amount: payment.amount, currency: payment.currency || 'INR', status, method: payment.method || null,
    failureReason: payment.error_description || null,
  };
  const tx = await prisma.paymentTransaction.upsert({
    where: { razorpayPaymentId: payment.id },
    create: data,
    // Never downgrade a captured payment back to authorized if events arrive out of order
    update: status === 'CAPTURED' || status === 'REFUNDED' || status === 'FAILED' ? { status, method: data.method, failureReason: data.failureReason } : {},
  });
  if (tx.status === 'CAPTURED' || tx.status === 'AUTHORIZED') {
    const fresh = await prisma.subscription.findUnique({ where: { id: subscription.id }, include: { plan: true } });
    await invoices.createForTransaction(tx, fresh, fresh.plan);
  }
  return tx;
};

// Apply Razorpay's view of a subscription to our record. Periods only move forward.
const syncFromEntity = async (subscription, entity) => {
  const patch = {};
  const status = RZP_STATUS[entity.status];
  if (status) patch.status = status;
  const start = fromUnix(entity.current_start);
  const end = fromUnix(entity.current_end);
  if (end && (!subscription.currentPeriodEnd || end >= subscription.currentPeriodEnd)) {
    patch.currentPeriodStart = start;
    patch.currentPeriodEnd = end;
  }
  if (entity.plan_id) {
    const plan = await findPlanByRazorpayId(entity.plan_id);
    if (plan && plan.id !== subscription.planId) {
      patch.planId = plan.id;
      patch.billingCycle = plan.razorpayPlanIdYearly === entity.plan_id ? 'YEARLY' : 'MONTHLY';
      if (subscription.pendingPlanId === plan.id) patch.pendingPlanId = null;
    }
  }
  if (status === 'CANCELLED' || status === 'COMPLETED' || status === 'EXPIRED') {
    const endedAt = entity.ended_at ? fromUnix(entity.ended_at) : new Date();
    if (status === 'CANCELLED') patch.cancelledAt = subscription.cancelledAt || endedAt;
    // Access ends when Razorpay ends the subscription, never later than our recorded period end
    const recordedEnd = patch.currentPeriodEnd || subscription.currentPeriodEnd;
    if (!recordedEnd || endedAt < recordedEnd) patch.currentPeriodEnd = endedAt;
  }
  if (entity.has_scheduled_changes === false && subscription.pendingPlanId && !patch.planId) patch.pendingPlanId = null;
  return prisma.subscription.update({ where: { id: subscription.id }, data: patch, include: { plan: true } });
};

// When a subscription becomes active, end any other subscription the user still holds (upgrade path).
const supersedeOthers = async (subscription) => {
  const others = await prisma.subscription.findMany({
    where: { userId: subscription.userId, id: { not: subscription.id }, status: { in: ['ACTIVE', 'PENDING'] } },
  });
  for (const other of others) {
    if (other.razorpaySubscriptionId) {
      await gateway.cancelSubscription(other.razorpaySubscriptionId, false).catch((e) => console.error('[billing] cancel superseded failed', e.message));
    }
    await prisma.subscription.update({ where: { id: other.id }, data: { status: 'CANCELLED', cancelledAt: new Date(), currentPeriodEnd: new Date() } });
  }
};

// Called by the frontend after Razorpay Checkout succeeds. The frontend's claim is never trusted:
// the HMAC signature is verified, then the payment and subscription are re-fetched from Razorpay.
const verifyCheckout = async (user, { razorpay_payment_id: paymentId, razorpay_subscription_id: rzpSubId, razorpay_signature: signature }) => {
  const subscription = await prisma.subscription.findUnique({ where: { razorpaySubscriptionId: rzpSubId } });
  if (!subscription || subscription.userId !== user.id) throw AppError.notFound('Subscription not found');
  if (!gateway.verifyPaymentSignature({ paymentId, subscriptionId: rzpSubId, signature })) {
    throw AppError.badRequest('Payment signature verification failed', 'SIGNATURE_INVALID');
  }
  const [payment, rzpSub] = await Promise.all([gateway.fetchPayment(paymentId), gateway.fetchSubscription(rzpSubId)]);
  if (!['authorized', 'captured'].includes(payment.status)) {
    throw AppError.badRequest(`Payment is ${payment.status}, not completed`, 'PAYMENT_NOT_CAPTURED');
  }
  let updated = await syncFromEntity(subscription, rzpSub);
  if (updated.status === 'CREATED') {
    // Razorpay can take a moment to flip the subscription to active after authentication; the payment is verified.
    updated = await prisma.subscription.update({ where: { id: subscription.id }, data: { status: 'ACTIVE' }, include: { plan: true } });
  }
  await recordPayment(updated, payment);
  await supersedeOthers(updated);
  await notifications.notify(user.id, { type: 'billing.activated', title: `You're now on the ${updated.plan.name} plan`, link: '/billing' });
  return updated;
};

// ───────────────────────── Plan changes ─────────────────────────

const changePlan = async (user, { planCode, billingCycle }) => {
  const current = await plans.getActiveSubscription(user.id);
  if (!current || current.status === 'CANCELLED') throw AppError.badRequest('You have no active paid subscription. Choose a plan to subscribe.', 'NO_SUBSCRIPTION');
  const target = await plans.getPlanByCode(planCode);

  if (target.code === 'FREE') return cancel(user, { immediately: false });

  const targetMonthly = monthlyEquivalent(target, billingCycle);
  const currentMonthly = monthlyEquivalent(current.plan, current.billingCycle);
  if (target.id === current.planId && billingCycle === current.billingCycle) throw AppError.conflict('You are already on this plan', 'ALREADY_SUBSCRIBED');

  if (targetMonthly > currentMonthly) {
    // Upgrades take effect immediately through a fresh checkout; the old subscription is cancelled on success.
    return { action: 'CHECKOUT', checkout: await startCheckout(user, { planCode, billingCycle }) };
  }

  // Downgrade: scheduled at Razorpay for the end of the current cycle.
  if (!current.razorpaySubscriptionId) throw AppError.badRequest('This subscription is not managed through Razorpay. Cancel it and subscribe to the new plan.', 'CHANGE_NOT_SUPPORTED');
  const planId = rzpPlanId(target, billingCycle);
  if (!planId) throw AppError.unavailable('This plan has not been synced with Razorpay yet', 'PLAN_NOT_SYNCED');
  try {
    await gateway.updateSubscription(current.razorpaySubscriptionId, { plan_id: planId, schedule_change_at: 'cycle_end', customer_notify: 1 });
  } catch (e) {
    throw AppError.badRequest(`${e.message}. Some payment methods (e.g. UPI AutoPay) do not support plan changes — cancel and re-subscribe instead.`, 'CHANGE_NOT_SUPPORTED');
  }
  const updated = await prisma.subscription.update({ where: { id: current.id }, data: { pendingPlanId: target.id }, include: { plan: true } });
  return { action: 'SCHEDULED', subscription: updated, effectiveAt: current.currentPeriodEnd };
};

const cancelScheduledChange = async (user) => {
  const current = await plans.getActiveSubscription(user.id);
  if (!current?.pendingPlanId) throw AppError.badRequest('There is no scheduled plan change');
  await gateway.cancelScheduledChanges(current.razorpaySubscriptionId);
  return prisma.subscription.update({ where: { id: current.id }, data: { pendingPlanId: null }, include: { plan: true } });
};

const cancel = async (user, { immediately }) => {
  const current = await plans.getActiveSubscription(user.id);
  if (!current || current.status === 'CANCELLED') throw AppError.badRequest('You have no active subscription to cancel', 'NO_SUBSCRIPTION');
  if (current.cancelAtPeriodEnd && !immediately) throw AppError.badRequest('Your subscription is already set to cancel at the end of the period');
  // Seeded/manually granted subscriptions have no Razorpay counterpart
  if (current.razorpaySubscriptionId) await gateway.cancelSubscription(current.razorpaySubscriptionId, !immediately);
  const updated = await prisma.subscription.update({
    where: { id: current.id },
    data: immediately
      ? { status: 'CANCELLED', cancelledAt: new Date(), currentPeriodEnd: new Date(), pendingPlanId: null }
      : { cancelAtPeriodEnd: true, pendingPlanId: null },
    include: { plan: true },
  });
  await notifications.notify(user.id, {
    type: 'billing.cancelled', link: '/billing',
    title: immediately ? 'Your subscription was cancelled' : `Your ${current.plan.name} plan will end on ${current.currentPeriodEnd?.toDateString() || 'the period end'}`,
  });
  return { action: 'CANCELLED', subscription: updated };
};

// ───────────────────────── Webhooks ─────────────────────────

const resolveSubscription = async (rzpSubId) =>
  rzpSubId ? prisma.subscription.findUnique({ where: { razorpaySubscriptionId: rzpSubId }, include: { plan: true, user: true } }) : null;

const handlers = {
  'subscription.authenticated': async ({ subscription: sub, entity }) => sub && syncFromEntity(sub, entity),
  'subscription.activated': async ({ subscription: sub, entity }) => {
    if (!sub) return;
    const updated = await syncFromEntity(sub, entity);
    await supersedeOthers(updated);
  },
  'subscription.charged': async ({ subscription: sub, entity, payment }) => {
    if (!sub) return;
    const wasPending = sub.status === 'PENDING';
    const updated = await syncFromEntity(sub, entity);
    if (payment) await recordPayment(updated, payment);
    if (wasPending) await notifications.notify(sub.userId, { type: 'billing.recovered', title: 'Payment received — your subscription is active again', link: '/billing' });
  },
  'subscription.updated': async ({ subscription: sub, entity }) => sub && syncFromEntity(sub, entity),
  'subscription.pending': async ({ subscription: sub, entity }) => {
    if (!sub) return;
    await syncFromEntity(sub, entity);
    await notifications.notify(sub.userId, { type: 'billing.payment_failed', title: 'Renewal payment failed — Razorpay will retry', body: 'Update your payment method to avoid losing access.', link: '/billing' });
    await email.sendPaymentFailed(sub.user, sub.plan.name);
  },
  'subscription.halted': async ({ subscription: sub, entity }) => {
    if (!sub) return;
    await syncFromEntity(sub, entity);
    await notifications.notify(sub.userId, { type: 'billing.halted', title: 'Your subscription was paused after repeated payment failures', body: 'You have been moved to the Free plan.', link: '/billing' });
  },
  'subscription.cancelled': async ({ subscription: sub, entity }) => sub && syncFromEntity(sub, entity),
  'subscription.completed': async ({ subscription: sub, entity }) => sub && syncFromEntity(sub, entity),
  'payment.failed': async ({ payment }) => {
    if (!payment) return;
    let sub = await resolveSubscription(payment.subscription_id);
    if (!sub && payment.email) {
      const user = await prisma.user.findUnique({ where: { email: payment.email.toLowerCase() } });
      if (user) sub = await prisma.subscription.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, include: { plan: true, user: true } });
    }
    if (!sub) return;
    await recordPayment(sub, { ...payment, status: 'failed' });
  },
};

const processWebhook = async (rawBody, signature, eventIdHeader) => {
  if (!gateway.verifyWebhookSignature(rawBody, signature)) throw AppError.badRequest('Invalid webhook signature', 'SIGNATURE_INVALID');
  let event;
  try { event = JSON.parse(rawBody.toString('utf8')); } catch { throw AppError.badRequest('Malformed webhook payload'); }

  const eventId = eventIdHeader || `body:${sha256(rawBody)}`;
  let record;
  try {
    record = await prisma.webhookEvent.create({ data: { eventId, eventType: event.event, payload: event } });
  } catch (e) {
    if (e.code !== 'P2002') throw e;
    record = await prisma.webhookEvent.findUnique({ where: { eventId } });
    if (record.processedAt) return { duplicate: true };
  }

  const handler = handlers[event.event];
  if (!handler) {
    await prisma.webhookEvent.update({ where: { id: record.id }, data: { processedAt: new Date() } });
    return { ignored: true };
  }
  try {
    const entity = event.payload?.subscription?.entity;
    const payment = event.payload?.payment?.entity;
    const subscription = await resolveSubscription(entity?.id || payment?.subscription_id);
    await handler({ subscription, entity, payment, event });
    await prisma.webhookEvent.update({ where: { id: record.id }, data: { processedAt: new Date(), error: null } });
    return { processed: true };
  } catch (e) {
    await prisma.webhookEvent.update({ where: { id: record.id }, data: { error: String(e.message).slice(0, 500) } });
    throw e; // non-2xx makes Razorpay retry
  }
};

// ───────────────────────── History ─────────────────────────

const listPayments = (userId) => prisma.paymentTransaction.findMany({
  where: { userId }, include: { invoice: { select: { id: true, number: true } }, subscription: { include: { plan: { select: { name: true } } } } },
  orderBy: { createdAt: 'desc' }, take: 100,
});
const listInvoices = (userId) => prisma.invoice.findMany({ where: { userId }, orderBy: { issuedAt: 'desc' }, take: 100 });

// ───────────────────────── Razorpay plan sync ─────────────────────────

const syncRazorpayPlans = async () => {
  const results = [];
  for (const plan of await prisma.plan.findMany({ where: { code: { not: 'FREE' } } })) {
    const patch = {};
    for (const [cycle, period, field, amount] of [['MONTHLY', 'monthly', 'razorpayPlanIdMonthly', plan.priceMonthly], ['YEARLY', 'yearly', 'razorpayPlanIdYearly', plan.priceYearly]]) {
      if (plan[field] || amount <= 0) continue;
      const created = await gateway.createPlan({ period, amount, currency: plan.currency, name: `WorkSpace Pro ${plan.name} (${cycle.toLowerCase()})`, description: plan.description || undefined });
      patch[field] = created.id;
      results.push({ plan: plan.code, cycle, razorpayPlanId: created.id });
    }
    if (Object.keys(patch).length) await prisma.plan.update({ where: { id: plan.id }, data: patch });
  }
  return results;
};

module.exports = {
  overview, startCheckout, verifyCheckout, changePlan, cancelScheduledChange, cancel, processWebhook,
  listPayments, listInvoices, syncRazorpayPlans, recordPayment, monthlyEquivalent,
};
