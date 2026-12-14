const request = require('supertest');
const bcrypt = require('bcryptjs');
const prisma = require('../src/config/prisma');
const createApp = require('../src/app');
const PLANS = require('../src/config/plans');
const auth = require('../src/services/auth.service');
const { outbox } = require('../src/services/email.service');

const app = createApp();
const api = () => request(app);

const TABLES = ['WebhookEvent', 'Invoice', 'PaymentTransaction', 'Subscription', 'Plan', 'ChatMessage', 'ActivityLog', 'Notification', 'Attachment',
  'TaskComment', 'Task', 'Project', 'Invitation', 'WorkspaceMember', 'Workspace', 'VerificationToken', 'Session', 'User'];

const resetDb = async () => {
  await prisma.$executeRawUnsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(', ')} CASCADE`);
  for (const p of PLANS) await prisma.plan.create({ data: { ...p, razorpayPlanIdMonthly: p.code === 'FREE' ? null : `plan_${p.code}_M`, razorpayPlanIdYearly: p.code === 'FREE' ? null : `plan_${p.code}_Y` } });
  outbox.length = 0;
};

let counter = 0;
const PASSWORD = 'Passw0rd!';
const createUser = async (overrides = {}) => {
  counter += 1;
  const user = await prisma.user.create({
    data: {
      name: overrides.name || `User ${counter}`, email: overrides.email || `user${counter}_${Date.now()}@test.dev`,
      passwordHash: await bcrypt.hash(PASSWORD, 4), emailVerified: overrides.emailVerified ?? true, role: overrides.role || 'USER',
    },
  });
  const token = auth.signAccessToken(user);
  return { user, token, auth: { Authorization: `Bearer ${token}` } };
};

const createWorkspace = async (owner, members = []) => {
  const res = await api().post('/api/workspaces').set(owner.auth).send({ name: 'Test Workspace' });
  if (res.status !== 201) throw new Error(`workspace create failed: ${JSON.stringify(res.body)}`);
  const ws = res.body.workspace;
  for (const [m, role] of members) await prisma.workspaceMember.create({ data: { workspaceId: ws.id, userId: m.user.id, role } });
  return ws;
};

const givePlan = async (user, code, status = 'ACTIVE') => {
  const plan = await prisma.plan.findUnique({ where: { code } });
  return prisma.subscription.create({ data: { userId: user.id, planId: plan.id, billingCycle: 'MONTHLY', status, currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } });
};

module.exports = { api, app, prisma, resetDb, createUser, createWorkspace, givePlan, outbox, PASSWORD };
