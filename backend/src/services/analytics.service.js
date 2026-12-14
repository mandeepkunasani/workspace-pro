const { Prisma } = require('@prisma/client');
const prisma = require('../config/prisma');
const plans = require('./plan.service');
const projects = require('./project.service');
const { userSelect } = require('../utils/helpers');

const n = (v) => Number(v || 0);
const daysAgo = (d) => new Date(Date.now() - d * 864e5);

// Fill gaps so charts show a continuous axis
const fillDays = (rows, days, keys) => {
  const map = new Map(rows.map((r) => [new Date(r.day).toISOString().slice(0, 10), r]));
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const row = map.get(key) || {};
    out.push({ date: key, ...Object.fromEntries(keys.map((k) => [k, n(row[k])])) });
  }
  return out;
};
const fillMonths = (rows, months, keys) => {
  const map = new Map(rows.map((r) => [new Date(r.month).toISOString().slice(0, 7), r]));
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    const row = map.get(key) || {};
    out.push({ month: key, ...Object.fromEntries(keys.map((k) => [k, n(row[k])])) });
  }
  return out;
};

// ───────────── Personal dashboard ─────────────
const personal = async (userId) => {
  const wsFilter = { project: { workspace: { members: { some: { userId } } } } };
  const weekAgo = daysAgo(7);
  const [workspaces, projectCount, openAssigned, completedThisWeek, overdue, completedSeries] = await Promise.all([
    prisma.workspaceMember.count({ where: { userId } }),
    prisma.project.count({ where: { workspace: { members: { some: { userId } } }, status: { not: 'ARCHIVED' } } }),
    prisma.task.count({ where: { ...wsFilter, assigneeId: userId, status: { not: 'COMPLETED' } } }),
    prisma.task.count({ where: { ...wsFilter, assigneeId: userId, status: 'COMPLETED', completedAt: { gte: weekAgo } } }),
    prisma.task.count({ where: { ...wsFilter, assigneeId: userId, status: { not: 'COMPLETED' }, dueDate: { lt: new Date() } } }),
    prisma.$queryRaw`
      SELECT date_trunc('day', t."completedAt") AS day, COUNT(*)::int AS completed
      FROM "Task" t JOIN "Project" p ON p.id = t."projectId"
      JOIN "WorkspaceMember" m ON m."workspaceId" = p."workspaceId" AND m."userId" = ${userId}
      WHERE t."completedAt" >= ${daysAgo(14)}
      GROUP BY 1 ORDER BY 1`,
  ]);
  return {
    stats: { workspaces, projects: projectCount, openAssigned, completedThisWeek, overdue },
    completedSeries: fillDays(completedSeries, 14, ['completed']),
  };
};

// ───────────── Workspace analytics ─────────────
const workspace = async (workspaceId) => {
  const ws = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { ownerId: true } });
  const plan = await plans.getEffectivePlan(ws.ownerId);
  const taskWhere = { project: { workspaceId } };
  const [projectList, byStatus, byPriority, overdue, members] = await Promise.all([
    projects.list(workspaceId),
    prisma.task.groupBy({ by: ['status'], where: taskWhere, _count: { _all: true } }),
    prisma.task.groupBy({ by: ['priority'], where: taskWhere, _count: { _all: true } }),
    prisma.task.count({ where: { ...taskWhere, status: { not: 'COMPLETED' }, dueDate: { lt: new Date() } } }),
    prisma.workspaceMember.count({ where: { workspaceId } }),
  ]);
  const statusCounts = { TODO: 0, IN_PROGRESS: 0, COMPLETED: 0 };
  byStatus.forEach((r) => { statusCounts[r.status] = r._count._all; });
  const totalTasks = statusCounts.TODO + statusCounts.IN_PROGRESS + statusCounts.COMPLETED;

  const basic = {
    stats: {
      projects: projectList.length, activeProjects: projectList.filter((p) => p.status === 'ACTIVE').length,
      totalTasks, completedTasks: statusCounts.COMPLETED, overdue, members,
      completionRate: totalTasks ? Math.round((statusCounts.COMPLETED / totalTasks) * 100) : 0,
    },
    tasksByStatus: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
    tasksByPriority: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((p) => ({ priority: p, count: byPriority.find((r) => r.priority === p)?._count._all || 0 })),
    projectCompletion: projectList.map((p) => ({ id: p.id, name: p.name, color: p.color, progress: p.progress, total: p.taskCounts.total, completed: p.taskCounts.COMPLETED })),
  };
  if (!plan.advancedAnalytics) return { ...basic, advanced: null, plan: { code: plan.code, advancedAnalytics: false } };

  const since = daysAgo(30);
  const [throughput, activity, workload] = await Promise.all([
    prisma.$queryRaw`
      SELECT d.bucket AS "day", COALESCE(c.created, 0)::int AS created, COALESCE(x.completed, 0)::int AS completed
      FROM (SELECT generate_series(date_trunc('day', ${since}::timestamp), date_trunc('day', now()), interval '1 day') AS bucket) d
      LEFT JOIN (SELECT date_trunc('day', t."createdAt") AS bucket, COUNT(*) AS created FROM "Task" t JOIN "Project" p ON p.id = t."projectId"
                 WHERE p."workspaceId" = ${workspaceId} AND t."createdAt" >= ${since} GROUP BY 1) c ON c.bucket = d.bucket
      LEFT JOIN (SELECT date_trunc('day', t."completedAt") AS bucket, COUNT(*) AS completed FROM "Task" t JOIN "Project" p ON p.id = t."projectId"
                 WHERE p."workspaceId" = ${workspaceId} AND t."completedAt" >= ${since} GROUP BY 1) x ON x.bucket = d.bucket
      ORDER BY d.bucket`,
    prisma.$queryRaw`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::int AS events, COUNT(DISTINCT "actorId")::int AS "activeMembers"
      FROM "ActivityLog" WHERE "workspaceId" = ${workspaceId} AND "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
    prisma.workspaceMember.findMany({ where: { workspaceId }, include: { user: { select: userSelect } } }),
  ]);
  const perUser = await prisma.task.groupBy({ by: ['assigneeId', 'status'], where: { ...taskWhere, assigneeId: { not: null } }, _count: { _all: true } });
  const workloadRows = workload.map((m) => {
    const rows = perUser.filter((r) => r.assigneeId === m.userId);
    const get = (s) => rows.find((r) => r.status === s)?._count._all || 0;
    return { userId: m.userId, name: m.user.name, todo: get('TODO'), inProgress: get('IN_PROGRESS'), completed: get('COMPLETED') };
  });
  return {
    ...basic,
    plan: { code: plan.code, advancedAnalytics: true },
    advanced: {
      throughput: throughput.map((r) => ({ date: new Date(r.day).toISOString().slice(0, 10), created: n(r.created), completed: n(r.completed) })),
      activity: fillDays(activity, 30, ['events', 'activeMembers']),
      workload: workloadRows,
    },
  };
};

// ───────────── Platform analytics (admin) ─────────────
const platform = async () => {
  const since12m = new Date(); since12m.setUTCDate(1); since12m.setUTCHours(0, 0, 0, 0); since12m.setUTCMonth(since12m.getUTCMonth() - 11);
  const [
    totalUsers, newUsers30, blockedUsers, totalWorkspaces, activeWorkspaces, totalProjects, completedProjects,
    totalTasks, completedTasks, activeSubs, revenue, userGrowth, subGrowth, revenueSeries, userActivity,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: daysAgo(30) } } }),
    prisma.user.count({ where: { isBlocked: true } }),
    prisma.workspace.count(),
    prisma.$queryRaw`SELECT COUNT(DISTINCT "workspaceId")::int AS c FROM "ActivityLog" WHERE "createdAt" >= ${daysAgo(30)} AND "workspaceId" IS NOT NULL`,
    prisma.project.count(),
    prisma.project.count({ where: { status: 'COMPLETED' } }),
    prisma.task.count(),
    prisma.task.count({ where: { status: 'COMPLETED' } }),
    prisma.subscription.findMany({ where: { status: { in: ['ACTIVE', 'PENDING'] } }, include: { plan: true } }),
    prisma.paymentTransaction.aggregate({ _sum: { amount: true }, _count: { _all: true }, where: { status: 'CAPTURED' } }),
    prisma.$queryRaw`SELECT date_trunc('month', "createdAt") AS month, COUNT(*)::int AS users FROM "User" WHERE "createdAt" >= ${since12m} GROUP BY 1`,
    prisma.$queryRaw`SELECT date_trunc('month', "createdAt") AS month, COUNT(*)::int AS subscriptions FROM "Subscription"
                     WHERE "createdAt" >= ${since12m} AND status NOT IN ('CREATED', 'EXPIRED') GROUP BY 1`,
    prisma.$queryRaw`SELECT date_trunc('month', "createdAt") AS month, SUM(amount)::bigint AS revenue FROM "PaymentTransaction"
                     WHERE status = 'CAPTURED' AND "createdAt" >= ${since12m} GROUP BY 1`,
    prisma.$queryRaw`SELECT date_trunc('day', "createdAt") AS day, COUNT(DISTINCT "actorId")::int AS "activeUsers", COUNT(*)::int AS events
                     FROM "ActivityLog" WHERE "createdAt" >= ${daysAgo(30)} GROUP BY 1`,
  ]);

  const mrr = Math.round(activeSubs.reduce((sum, s) => sum + (s.billingCycle === 'YEARLY' ? s.plan.priceYearly / 12 : s.plan.priceMonthly), 0));
  const byPlan = {};
  activeSubs.forEach((s) => { byPlan[s.plan.code] = (byPlan[s.plan.code] || 0) + 1; });
  const paidUserIds = new Set(activeSubs.map((s) => s.userId));

  // Cumulative user total by month for the growth chart
  const growth = fillMonths(userGrowth, 12, ['users']);
  const before = await prisma.user.count({ where: { createdAt: { lt: since12m } } });
  let running = before;
  growth.forEach((g) => { running += g.users; g.totalUsers = running; });

  return {
    stats: {
      totalUsers, newUsers30, blockedUsers, totalWorkspaces, activeWorkspaces: n(activeWorkspaces[0]?.c), totalProjects, completedProjects,
      totalTasks, completedTasks, projectCompletionRate: totalProjects ? Math.round((completedProjects / totalProjects) * 100) : 0,
      taskCompletionRate: totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0,
      activeSubscriptions: activeSubs.length, mrr, arr: mrr * 12, totalRevenue: n(revenue._sum.amount), payments: revenue._count._all,
      paidUsers: paidUserIds.size, freeUsers: totalUsers - paidUserIds.size,
    },
    subscriptionsByPlan: ['PRO', 'ENTERPRISE'].map((code) => ({ plan: code, count: byPlan[code] || 0 })).concat([{ plan: 'FREE', count: totalUsers - paidUserIds.size }]),
    userGrowth: growth,
    subscriptionGrowth: fillMonths(subGrowth, 12, ['subscriptions']),
    revenue: fillMonths(revenueSeries, 12, ['revenue']),
    userActivity: fillDays(userActivity, 30, ['activeUsers', 'events']),
  };
};

module.exports = { personal, workspace, platform, Prisma };
