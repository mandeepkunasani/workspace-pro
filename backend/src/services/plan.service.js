const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

const ENTITLED_STATUSES = ['ACTIVE', 'PENDING']; // PENDING = renewal retrying (grace period)

const listPlans = (includeInactive = false) =>
  prisma.plan.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: { sortOrder: 'asc' } });

const getPlanByCode = async (code) => {
  const plan = await prisma.plan.findUnique({ where: { code } });
  if (!plan) throw AppError.notFound(`Plan ${code} not found`);
  return plan;
};

const getActiveSubscription = (userId) => prisma.subscription.findFirst({
  where: {
    userId,
    OR: [{ status: { in: ENTITLED_STATUSES } }, { status: 'CANCELLED', currentPeriodEnd: { gt: new Date() } }],
  },
  include: { plan: true },
  orderBy: { createdAt: 'desc' },
});

const getEffectivePlan = async (userId) => {
  const sub = await getActiveSubscription(userId);
  return sub ? sub.plan : getPlanByCode('FREE');
};

const limitError = (what, plan) =>
  AppError.paymentRequired(`Your ${plan.name} plan allows ${what}. Upgrade your plan to add more.`, 'PLAN_LIMIT');

const assertCanCreateWorkspace = async (userId) => {
  const plan = await getEffectivePlan(userId);
  if (plan.maxWorkspaces === null) return;
  const owned = await prisma.workspace.count({ where: { ownerId: userId } });
  if (owned >= plan.maxWorkspaces) throw limitError(`${plan.maxWorkspaces} workspace${plan.maxWorkspaces === 1 ? '' : 's'}`, plan);
};

const assertCanCreateProject = async (workspace) => {
  const plan = await getEffectivePlan(workspace.ownerId);
  if (plan.maxProjects === null) return;
  const count = await prisma.project.count({ where: { workspaceId: workspace.id } });
  if (count >= plan.maxProjects) throw limitError(`${plan.maxProjects} projects per workspace`, plan);
};

const assertCanAddMember = async (workspace) => {
  const plan = await getEffectivePlan(workspace.ownerId);
  if (plan.maxMembers === null) return;
  const [members, pending] = await Promise.all([
    prisma.workspaceMember.count({ where: { workspaceId: workspace.id } }),
    prisma.invitation.count({ where: { workspaceId: workspace.id, status: 'PENDING', expiresAt: { gt: new Date() } } }),
  ]);
  if (members + pending >= plan.maxMembers) throw limitError(`${plan.maxMembers} members per workspace (including pending invitations)`, plan);
};

const storageUsedBytes = async (ownerId) => {
  const agg = await prisma.attachment.aggregate({ _sum: { size: true }, where: { task: { project: { workspace: { ownerId } } } } });
  return agg._sum.size || 0;
};

const assertStorage = async (workspace, addBytes) => {
  const plan = await getEffectivePlan(workspace.ownerId);
  const used = await storageUsedBytes(workspace.ownerId);
  if (used + addBytes > plan.storageMb * 1024 * 1024) throw limitError(`${plan.storageMb >= 1024 ? `${plan.storageMb / 1024} GB` : `${plan.storageMb} MB`} of storage`, plan);
};

const usage = async (userId) => {
  const [plan, workspaces, storage] = await Promise.all([
    getEffectivePlan(userId),
    prisma.workspace.findMany({ where: { ownerId: userId }, select: { id: true, name: true, _count: { select: { projects: true, members: true } } } }),
    storageUsedBytes(userId),
  ]);
  return {
    plan,
    workspaces: { used: workspaces.length, limit: plan.maxWorkspaces },
    maxProjectsInWorkspace: Math.max(0, ...workspaces.map((w) => w._count.projects)),
    maxMembersInWorkspace: Math.max(0, ...workspaces.map((w) => w._count.members)),
    storage: { usedBytes: storage, limitBytes: plan.storageMb * 1024 * 1024 },
  };
};

module.exports = {
  listPlans, getPlanByCode, getActiveSubscription, getEffectivePlan,
  assertCanCreateWorkspace, assertCanCreateProject, assertCanAddMember, assertStorage, storageUsedBytes, usage,
};
