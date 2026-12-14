const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { paginate, pageResult, publicUser, userSelect, toCsv } = require('../utils/helpers');
const auth = require('./auth.service');
const notifications = require('./notification.service');

const listUsers = async (query) => {
  const pg = paginate(query);
  const where = {
    ...(query.search ? { OR: [{ name: { contains: query.search, mode: 'insensitive' } }, { email: { contains: query.search, mode: 'insensitive' } }] } : {}),
    ...(query.role ? { role: query.role } : {}),
    ...(query.status === 'blocked' ? { isBlocked: true } : query.status === 'active' ? { isBlocked: false } : {}),
    ...(query.verified === 'true' ? { emailVerified: true } : query.verified === 'false' ? { emailVerified: false } : {}),
    ...(query.plan === 'FREE' ? { subscriptions: { none: { status: { in: ['ACTIVE', 'PENDING'] } } } } : query.plan ? { subscriptions: { some: { status: { in: ['ACTIVE', 'PENDING'] }, plan: { code: query.plan } } } } : {}),
  };
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where, orderBy: { [query.sort === 'name' ? 'name' : 'createdAt']: query.sort === 'name' ? 'asc' : 'desc' }, skip: pg.skip, take: pg.take,
      include: {
        subscriptions: { where: { status: { in: ['ACTIVE', 'PENDING'] } }, include: { plan: { select: { code: true, name: true } } }, take: 1 },
        _count: { select: { ownedWorkspaces: true, memberships: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);
  return pageResult(users.map((u) => ({ ...publicUser(u), plan: u.subscriptions[0]?.plan?.code || 'FREE', counts: u._count })), total, pg);
};

const getUser = async (id) => {
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      subscriptions: { include: { plan: true }, orderBy: { createdAt: 'desc' } },
      transactions: { orderBy: { createdAt: 'desc' }, take: 20 },
      memberships: { include: { workspace: { select: { id: true, name: true } } } },
      _count: { select: { assignedTasks: true, comments: true } },
    },
  });
  if (!user) throw AppError.notFound('User not found');
  return { ...publicUser(user), subscriptions: user.subscriptions, transactions: user.transactions, memberships: user.memberships, counts: user._count };
};

const setBlocked = async (adminId, userId, blocked) => {
  if (adminId === userId) throw AppError.badRequest('You cannot block your own account');
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw AppError.notFound('User not found');
  if (target.role === 'ADMIN' && blocked) throw AppError.forbidden('Administrators cannot be blocked');
  const user = await prisma.user.update({ where: { id: userId }, data: { isBlocked: blocked } });
  if (blocked) await auth.revokeAllSessions(userId);
  else await notifications.notify(userId, { type: 'account.unblocked', title: 'Your account has been restored' });
  await prisma.activityLog.create({ data: { actorId: adminId, action: blocked ? 'admin.user_blocked' : 'admin.user_unblocked', entityType: 'user', entityId: userId, metadata: { email: user.email } } });
  return publicUser(user);
};

const SUB_STATUSES = ['CREATED', 'ACTIVE', 'PENDING', 'HALTED', 'CANCELLED', 'COMPLETED', 'EXPIRED'];
const PAY_STATUSES = ['CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED'];

const listSubscriptions = async (query) => {
  const pg = paginate(query);
  const where = {
    status: SUB_STATUSES.includes(query.status) ? query.status : { notIn: ['CREATED', 'EXPIRED'] },
    ...(query.plan ? { plan: { code: query.plan } } : {}),
    ...(query.search ? { user: { OR: [{ email: { contains: query.search, mode: 'insensitive' } }, { name: { contains: query.search, mode: 'insensitive' } }] } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.subscription.findMany({ where, include: { user: { select: userSelect }, plan: { select: { code: true, name: true, priceMonthly: true, priceYearly: true } } }, orderBy: { createdAt: 'desc' }, skip: pg.skip, take: pg.take }),
    prisma.subscription.count({ where }),
  ]);
  return pageResult(items, total, pg);
};

const listTransactions = async (query) => {
  const pg = paginate(query);
  const where = {
    ...(PAY_STATUSES.includes(query.status) ? { status: query.status } : {}),
    ...(query.search ? { OR: [{ razorpayPaymentId: { contains: query.search } }, { user: { email: { contains: query.search, mode: 'insensitive' } } }] } : {}),
  };
  const [items, total, sum] = await Promise.all([
    prisma.paymentTransaction.findMany({ where, include: { user: { select: userSelect }, invoice: { select: { id: true, number: true } } }, orderBy: { createdAt: 'desc' }, skip: pg.skip, take: pg.take }),
    prisma.paymentTransaction.count({ where }),
    prisma.paymentTransaction.aggregate({ where: { ...where, status: 'CAPTURED' }, _sum: { amount: true } }),
  ]);
  return { ...pageResult(items, total, pg), capturedTotal: sum._sum.amount || 0 };
};

const updatePlan = async (adminId, id, data) => {
  const plan = await prisma.plan.findUnique({ where: { id } });
  if (!plan) throw AppError.notFound('Plan not found');
  if (plan.code === 'FREE' && (data.priceMonthly || data.priceYearly)) throw AppError.badRequest('The Free plan cannot have a price');
  if (plan.code === 'FREE' && data.isActive === false) throw AppError.badRequest('The Free plan cannot be disabled');
  const patch = { ...data };
  // Razorpay plans are immutable: a price change needs a new Razorpay plan (created by "Sync with Razorpay").
  // Existing subscribers keep their current price.
  if (data.priceMonthly !== undefined && data.priceMonthly !== plan.priceMonthly) patch.razorpayPlanIdMonthly = null;
  if (data.priceYearly !== undefined && data.priceYearly !== plan.priceYearly) patch.razorpayPlanIdYearly = null;
  const updated = await prisma.plan.update({ where: { id }, data: patch });
  await prisma.activityLog.create({ data: { actorId: adminId, action: 'admin.plan_updated', entityType: 'plan', entityId: id, metadata: { code: plan.code, changes: data } } });
  return updated;
};

const listWorkspaces = async (query) => {
  const pg = paginate(query);
  const where = query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {};
  const [items, total] = await Promise.all([
    prisma.workspace.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: pg.skip, take: pg.take,
      include: { owner: { select: userSelect }, _count: { select: { members: true, projects: true, activities: true } } },
    }),
    prisma.workspace.count({ where }),
  ]);
  const lastActivity = await prisma.activityLog.groupBy({ by: ['workspaceId'], where: { workspaceId: { in: items.map((w) => w.id) } }, _max: { createdAt: true } });
  return pageResult(items.map((w) => ({ ...w, lastActivityAt: lastActivity.find((a) => a.workspaceId === w.id)?._max.createdAt || null })), total, pg);
};

const listActivity = async (query) => {
  const pg = paginate(query);
  const where = {
    ...(query.workspaceId ? { workspaceId: query.workspaceId } : {}),
    ...(query.action ? { action: { startsWith: query.action } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.activityLog.findMany({ where, include: { actor: { select: userSelect }, workspace: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' }, skip: pg.skip, take: pg.take }),
    prisma.activityLog.count({ where }),
  ]);
  return pageResult(items, total, pg);
};

const rupees = (paise) => (paise / 100).toFixed(2);
const inRange = (from, to) => ({ ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}) });

const report = async (type, { from, to }) => {
  const createdAt = inRange(from, to);
  if (type === 'users') {
    const users = await prisma.user.findMany({ where: { createdAt }, orderBy: { createdAt: 'asc' }, include: { subscriptions: { where: { status: { in: ['ACTIVE', 'PENDING'] } }, include: { plan: true }, take: 1 } } });
    return toCsv(['id', 'name', 'email', 'role', 'verified', 'blocked', 'plan', 'created_at', 'last_login_at'],
      users.map((u) => [u.id, u.name, u.email, u.role, u.emailVerified, u.isBlocked, u.subscriptions[0]?.plan.code || 'FREE', u.createdAt, u.lastLoginAt]));
  }
  if (type === 'transactions') {
    const txs = await prisma.paymentTransaction.findMany({ where: { createdAt }, orderBy: { createdAt: 'asc' }, include: { user: true, invoice: true } });
    return toCsv(['id', 'date', 'user_email', 'razorpay_payment_id', 'amount_inr', 'currency', 'status', 'method', 'invoice', 'failure_reason'],
      txs.map((t) => [t.id, t.createdAt, t.user.email, t.razorpayPaymentId, rupees(t.amount), t.currency, t.status, t.method, t.invoice?.number, t.failureReason]));
  }
  if (type === 'subscriptions') {
    const subs = await prisma.subscription.findMany({ where: { createdAt, status: { notIn: ['CREATED', 'EXPIRED'] } }, orderBy: { createdAt: 'asc' }, include: { user: true, plan: true } });
    return toCsv(['id', 'user_email', 'plan', 'cycle', 'status', 'razorpay_subscription_id', 'period_start', 'period_end', 'cancel_at_period_end', 'created_at'],
      subs.map((s) => [s.id, s.user.email, s.plan.code, s.billingCycle, s.status, s.razorpaySubscriptionId, s.currentPeriodStart, s.currentPeriodEnd, s.cancelAtPeriodEnd, s.createdAt]));
  }
  if (type === 'workspaces') {
    const ws = await prisma.workspace.findMany({ where: { createdAt }, orderBy: { createdAt: 'asc' }, include: { owner: true, _count: { select: { members: true, projects: true } } } });
    return toCsv(['id', 'name', 'owner_email', 'members', 'projects', 'created_at'], ws.map((w) => [w.id, w.name, w.owner.email, w._count.members, w._count.projects, w.createdAt]));
  }
  throw AppError.badRequest('Unknown report type');
};

module.exports = { listUsers, getUser, setBlocked, listSubscriptions, listTransactions, updatePlan, listWorkspaces, listActivity, report };
