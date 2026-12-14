const crypto = require('crypto');
const { api, prisma, resetDb, createUser, givePlan } = require('./helpers');
const gateway = require('../src/services/razorpay.gateway');
const plans = require('../src/services/plan.service');

const KEY_SECRET = 'test_key_secret';
const WEBHOOK_SECRET = 'test_webhook_secret';
const sign = (secret, payload) => crypto.createHmac('sha256', secret).update(payload).digest('hex');
const now = () => Math.floor(Date.now() / 1000);

const sendWebhook = (event, { eventId = `evt_${crypto.randomBytes(6).toString('hex')}`, secret = WEBHOOK_SECRET } = {}) => {
  const raw = JSON.stringify(event);
  return api().post('/api/webhooks/razorpay')
    .set('Content-Type', 'application/json').set('x-razorpay-signature', sign(secret, raw)).set('x-razorpay-event-id', eventId)
    .send(raw);
};
const subEntity = (id, overrides = {}) => ({ id, entity: 'subscription', plan_id: 'plan_PRO_M', status: 'active', current_start: now(), current_end: now() + 30 * 86400, ...overrides });
const payEntity = (id, overrides = {}) => ({ id, entity: 'payment', amount: 79900, currency: 'INR', status: 'captured', method: 'upi', ...overrides });

let user;
beforeEach(async () => {
  await resetDb();
  jest.restoreAllMocks();
  user = await createUser();
  jest.spyOn(gateway, 'createSubscription').mockImplementation(async ({ planId }) => ({ id: `sub_${crypto.randomBytes(5).toString('hex')}`, plan_id: planId, status: 'created' }));
  jest.spyOn(gateway, 'cancelSubscription').mockResolvedValue({ status: 'cancelled' });
  jest.spyOn(gateway, 'updateSubscription').mockResolvedValue({ status: 'active', has_scheduled_changes: true });
});
afterAll(() => prisma.$disconnect());

const checkout = async (planCode = 'PRO', billingCycle = 'MONTHLY', who = user) => {
  const res = await api().post('/api/billing/checkout').set(who.auth).send({ planCode, billingCycle });
  expect(res.status).toBe(201);
  return res.body;
};

describe('checkout & server-side verification', () => {
  test('creates a Razorpay subscription and a local CREATED record', async () => {
    const body = await checkout();
    expect(body).toMatchObject({ keyId: 'rzp_test_dummykey', amount: 79900, planName: 'Pro', billingCycle: 'MONTHLY' });
    expect(gateway.createSubscription).toHaveBeenCalledWith(expect.objectContaining({ planId: 'plan_PRO_M', totalCount: 120 }));
    const sub = await prisma.subscription.findUnique({ where: { razorpaySubscriptionId: body.razorpaySubscriptionId } });
    expect(sub.status).toBe('CREATED');
    // A CREATED subscription grants nothing yet
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('FREE');
  });

  test('unverified emails cannot subscribe', async () => {
    const u = await createUser({ emailVerified: false });
    expect((await api().post('/api/billing/checkout').set(u.auth).send({ planCode: 'PRO', billingCycle: 'MONTHLY' })).status).toBe(403);
  });

  test('a forged signature is rejected and nothing is activated', async () => {
    const { razorpaySubscriptionId: subId } = await checkout();
    const fetchPayment = jest.spyOn(gateway, 'fetchPayment');
    const res = await api().post('/api/billing/verify').set(user.auth).send({
      razorpay_payment_id: 'pay_FAKE123', razorpay_subscription_id: subId, razorpay_signature: sign('wrong-secret', `pay_FAKE123|${subId}`),
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SIGNATURE_INVALID');
    expect(fetchPayment).not.toHaveBeenCalled();
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('FREE');
  });

  test('a valid signature for a payment Razorpay reports as failed is still rejected', async () => {
    const { razorpaySubscriptionId: subId } = await checkout();
    jest.spyOn(gateway, 'fetchPayment').mockResolvedValue(payEntity('pay_X1', { status: 'failed' }));
    jest.spyOn(gateway, 'fetchSubscription').mockResolvedValue(subEntity(subId, { status: 'created' }));
    const res = await api().post('/api/billing/verify').set(user.auth).send({ razorpay_payment_id: 'pay_X1', razorpay_subscription_id: subId, razorpay_signature: sign(KEY_SECRET, `pay_X1|${subId}`) });
    expect(res.status).toBe(400);
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('FREE');
  });

  test('another user cannot verify someone else\'s subscription', async () => {
    const { razorpaySubscriptionId: subId } = await checkout();
    const other = await createUser();
    const res = await api().post('/api/billing/verify').set(other.auth).send({ razorpay_payment_id: 'pay_X2', razorpay_subscription_id: subId, razorpay_signature: sign(KEY_SECRET, `pay_X2|${subId}`) });
    expect(res.status).toBe(404);
  });

  test('a valid signature + captured payment activates the plan, records the payment and issues an invoice', async () => {
    const { razorpaySubscriptionId: subId } = await checkout();
    jest.spyOn(gateway, 'fetchPayment').mockResolvedValue(payEntity('pay_OK1'));
    jest.spyOn(gateway, 'fetchSubscription').mockResolvedValue(subEntity(subId));
    const res = await api().post('/api/billing/verify').set(user.auth).send({ razorpay_payment_id: 'pay_OK1', razorpay_subscription_id: subId, razorpay_signature: sign(KEY_SECRET, `pay_OK1|${subId}`) });
    expect(res.status).toBe(200);
    expect(res.body.subscription.status).toBe('ACTIVE');
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('PRO');

    const payments = (await api().get('/api/billing/payments').set(user.auth)).body.items;
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ razorpayPaymentId: 'pay_OK1', amount: 79900, status: 'CAPTURED' });
    const invoices = (await api().get('/api/billing/invoices').set(user.auth)).body.items;
    expect(invoices).toHaveLength(1);

    const pdf = await api().get(`/api/billing/invoices/${invoices[0].id}/pdf`).set(user.auth).buffer(true).parse((r, cb) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => cb(null, Buffer.concat(c))); });
    expect(pdf.status).toBe(200);
    expect(pdf.body.slice(0, 4).toString()).toBe('%PDF');
    const other = await createUser();
    expect((await api().get(`/api/billing/invoices/${invoices[0].id}/pdf`).set(other.auth)).status).toBe(404);
  });
});

describe('plan changes & cancellation', () => {
  const activate = async (code = 'PRO', cycle = 'MONTHLY') => {
    const { razorpaySubscriptionId: subId } = await checkout(code, cycle);
    const planId = `plan_${code}_${cycle === 'YEARLY' ? 'Y' : 'M'}`;
    jest.spyOn(gateway, 'fetchPayment').mockResolvedValue(payEntity(`pay_${code}${cycle}`));
    jest.spyOn(gateway, 'fetchSubscription').mockResolvedValue(subEntity(subId, { plan_id: planId }));
    await api().post('/api/billing/verify').set(user.auth).send({ razorpay_payment_id: `pay_${code}${cycle}`, razorpay_subscription_id: subId, razorpay_signature: sign(KEY_SECRET, `pay_${code}${cycle}|${subId}`) });
    return subId;
  };

  test('upgrade goes through checkout and cancels the old subscription on success', async () => {
    const oldId = await activate('PRO');
    const res = await api().post('/api/billing/change-plan').set(user.auth).send({ planCode: 'ENTERPRISE', billingCycle: 'MONTHLY' });
    expect(res.body.action).toBe('CHECKOUT');
    const newId = res.body.checkout.razorpaySubscriptionId;
    jest.spyOn(gateway, 'fetchPayment').mockResolvedValue(payEntity('pay_UP1', { amount: 249900 }));
    jest.spyOn(gateway, 'fetchSubscription').mockResolvedValue(subEntity(newId, { plan_id: 'plan_ENTERPRISE_M' }));
    await api().post('/api/billing/verify').set(user.auth).send({ razorpay_payment_id: 'pay_UP1', razorpay_subscription_id: newId, razorpay_signature: sign(KEY_SECRET, `pay_UP1|${newId}`) });
    expect(gateway.cancelSubscription).toHaveBeenCalledWith(oldId, false);
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('ENTERPRISE');
    expect(await prisma.subscription.count({ where: { userId: user.user.id, status: 'ACTIVE' } })).toBe(1);
  });

  test('downgrade is scheduled at cycle end via Razorpay', async () => {
    const subId = await activate('ENTERPRISE');
    const res = await api().post('/api/billing/change-plan').set(user.auth).send({ planCode: 'PRO', billingCycle: 'MONTHLY' });
    expect(res.body.action).toBe('SCHEDULED');
    expect(gateway.updateSubscription).toHaveBeenCalledWith(subId, expect.objectContaining({ plan_id: 'plan_PRO_M', schedule_change_at: 'cycle_end' }));
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('ENTERPRISE');
    // Webhook later reports the change applied
    await sendWebhook({ event: 'subscription.charged', payload: { subscription: { entity: subEntity(subId, { plan_id: 'plan_PRO_M', current_start: now() + 30 * 86400, current_end: now() + 60 * 86400 }) }, payment: { entity: payEntity('pay_DOWN1') } } });
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('PRO');
  });

  test('cancel at period end keeps access; immediate cancel removes it', async () => {
    const subId = await activate('PRO');
    const res = await api().post('/api/billing/cancel').set(user.auth).send({ immediately: false });
    expect(res.body.subscription.cancelAtPeriodEnd).toBe(true);
    expect(gateway.cancelSubscription).toHaveBeenCalledWith(subId, true);
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('PRO');
    await api().post('/api/billing/cancel').set(user.auth).send({ immediately: true });
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('FREE');
  });
});

describe('webhooks', () => {
  let sub;
  beforeEach(async () => {
    sub = await givePlan(user.user, 'PRO');
    sub = await prisma.subscription.update({ where: { id: sub.id }, data: { razorpaySubscriptionId: 'sub_WEBHOOK1' } });
  });

  test('rejects missing or invalid signatures', async () => {
    const raw = JSON.stringify({ event: 'subscription.halted', payload: { subscription: { entity: subEntity('sub_WEBHOOK1', { status: 'halted' }) } } });
    expect((await api().post('/api/webhooks/razorpay').set('Content-Type', 'application/json').send(raw)).status).toBe(400);
    expect((await sendWebhook(JSON.parse(raw), { secret: 'attacker' })).status).toBe(400);
    expect((await prisma.subscription.findUnique({ where: { id: sub.id } })).status).toBe('ACTIVE');
  });

  test('renewal charge records a payment + invoice and extends the period; duplicates are ignored', async () => {
    const end = now() + 60 * 86400;
    const event = { event: 'subscription.charged', payload: { subscription: { entity: subEntity('sub_WEBHOOK1', { current_end: end }) }, payment: { entity: payEntity('pay_RENEW1') } } };
    const first = await sendWebhook(event, { eventId: 'evt_dup_1' });
    expect(first.body.processed).toBe(true);
    const again = await sendWebhook(event, { eventId: 'evt_dup_1' });
    expect(again.body.duplicate).toBe(true);
    // A different event id for the same payment must not double-count either
    await sendWebhook(event, { eventId: 'evt_dup_2' });

    expect(await prisma.paymentTransaction.count({ where: { razorpayPaymentId: 'pay_RENEW1' } })).toBe(1);
    expect(await prisma.invoice.count({ where: { userId: user.user.id } })).toBe(1);
    const updated = await prisma.subscription.findUnique({ where: { id: sub.id } });
    expect(updated.currentPeriodEnd.getTime()).toBe(end * 1000);
  });

  test('failed renewal → PENDING (grace, still entitled) → HALTED (falls back to Free) → recovered', async () => {
    await sendWebhook({ event: 'payment.failed', payload: { payment: { entity: payEntity('pay_FAIL1', { status: 'failed', subscription_id: 'sub_WEBHOOK1', error_description: 'Card declined' }) } } });
    const failed = await prisma.paymentTransaction.findUnique({ where: { razorpayPaymentId: 'pay_FAIL1' } });
    expect(failed).toMatchObject({ status: 'FAILED', failureReason: 'Card declined' });

    await sendWebhook({ event: 'subscription.pending', payload: { subscription: { entity: subEntity('sub_WEBHOOK1', { status: 'pending' }) } } });
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('PRO');
    expect(await prisma.notification.count({ where: { userId: user.user.id, type: 'billing.payment_failed' } })).toBe(1);

    await sendWebhook({ event: 'subscription.halted', payload: { subscription: { entity: subEntity('sub_WEBHOOK1', { status: 'halted' }) } } });
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('FREE');

    await sendWebhook({ event: 'subscription.charged', payload: { subscription: { entity: subEntity('sub_WEBHOOK1', { current_end: now() + 90 * 86400 }) }, payment: { entity: payEntity('pay_RECOVER') } } });
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('PRO');
  });

  test('cancelled webhook ends the subscription; unknown events are acknowledged', async () => {
    await sendWebhook({ event: 'subscription.cancelled', payload: { subscription: { entity: subEntity('sub_WEBHOOK1', { status: 'cancelled', current_end: now() - 10, ended_at: now() }) } } });
    expect((await prisma.subscription.findUnique({ where: { id: sub.id } })).status).toBe('CANCELLED');
    expect((await plans.getEffectivePlan(user.user.id)).code).toBe('FREE');
    const unknown = await sendWebhook({ event: 'order.paid', payload: {} });
    expect(unknown.status).toBe(200);
    expect(unknown.body.ignored).toBe(true);
  });
});
