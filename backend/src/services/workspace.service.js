const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { slugify, userSelect } = require('../utils/helpers');
const { RANK } = require('../middleware/workspaceAccess');
const plans = require('./plan.service');
const activity = require('./activity.service');
const notifications = require('./notification.service');
const realtime = require('./realtime');

const list = async (userId) => {
  const memberships = await prisma.workspaceMember.findMany({
    where: { userId },
    include: {
      workspace: {
        include: {
          owner: { select: userSelect },
          _count: { select: { members: true, projects: true } },
        },
      },
    },
    orderBy: { joinedAt: 'asc' },
  });
  return memberships.map((m) => ({ ...m.workspace, myRole: m.role }));
};

const create = async (userId, { name, description }) => {
  await plans.assertCanCreateWorkspace(userId);
  const ws = await prisma.workspace.create({
    data: { name, description, slug: slugify(name), ownerId: userId, members: { create: { userId, role: 'OWNER' } } },
  });
  await activity.log({ workspaceId: ws.id, actorId: userId, action: 'workspace.created', entityType: 'workspace', entityId: ws.id, metadata: { name } });
  return { ...ws, myRole: 'OWNER' };
};

const get = async (workspaceId, membership) => {
  const ws = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: {
      owner: { select: userSelect },
      members: { include: { user: { select: userSelect } }, orderBy: { joinedAt: 'asc' } },
      _count: { select: { projects: true } },
    },
  });
  if (!ws) throw AppError.notFound('Workspace not found');
  const plan = await plans.getEffectivePlan(ws.ownerId);
  return { ...ws, myRole: membership.role, ownerPlan: { code: plan.code, name: plan.name, maxProjects: plan.maxProjects, maxMembers: plan.maxMembers, advancedAnalytics: plan.advancedAnalytics } };
};

const update = async (workspaceId, actorId, data) => {
  const ws = await prisma.workspace.update({ where: { id: workspaceId }, data });
  await activity.log({ workspaceId, actorId, action: 'workspace.updated', entityType: 'workspace', entityId: workspaceId, metadata: data });
  realtime.toWorkspace(workspaceId, 'workspace:updated', ws);
  return ws;
};

const remove = async (workspaceId) => {
  realtime.toWorkspace(workspaceId, 'workspace:deleted', { id: workspaceId });
  await prisma.workspace.delete({ where: { id: workspaceId } });
};

const listMembers = (workspaceId) => prisma.workspaceMember.findMany({
  where: { workspaceId }, include: { user: { select: userSelect } }, orderBy: { joinedAt: 'asc' },
});

// Role-change / removal rules:
//  - the OWNER cannot be changed or removed
//  - only the OWNER can promote to / demote from / remove an ADMIN
//  - nobody changes their own role
const assertCanManage = (actor, target, newRole) => {
  if (actor.userId === target.userId) throw AppError.badRequest('You cannot change your own membership here');
  if (target.role === 'OWNER') throw AppError.forbidden('The workspace owner cannot be changed or removed');
  if ((target.role === 'ADMIN' || newRole === 'ADMIN') && actor.role !== 'OWNER') {
    throw AppError.forbidden('Only the owner can manage admins');
  }
  if (RANK[actor.role] < RANK.ADMIN) throw AppError.forbidden();
};

const findMember = async (workspaceId, memberId) => {
  const m = await prisma.workspaceMember.findFirst({ where: { id: memberId, workspaceId } });
  if (!m) throw AppError.notFound('Member not found');
  return m;
};

const updateMemberRole = async (workspaceId, actor, memberId, role) => {
  const target = await findMember(workspaceId, memberId);
  assertCanManage(actor, target, role);
  const updated = await prisma.workspaceMember.update({ where: { id: memberId }, data: { role }, include: { user: { select: userSelect } } });
  await activity.log({ workspaceId, actorId: actor.userId, action: 'member.role_changed', entityType: 'member', entityId: target.userId, metadata: { name: updated.user.name, from: target.role, to: role } });
  realtime.toWorkspace(workspaceId, 'member:updated', updated);
  const ws = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { name: true } });
  await notifications.notify(target.userId, { type: 'member.role_changed', title: `Your role in ${ws.name} is now ${role.toLowerCase()}`, link: `/workspaces/${workspaceId}` });
  return updated;
};

const detachMember = async (workspaceId, userId) => {
  await prisma.$transaction([
    prisma.workspaceMember.deleteMany({ where: { workspaceId, userId } }),
    // Unassign their open tasks in this workspace
    prisma.task.updateMany({ where: { assigneeId: userId, project: { workspaceId } }, data: { assigneeId: null } }),
  ]);
  await realtime.leaveWorkspace(userId, workspaceId);
};

const removeMember = async (workspaceId, actor, memberId) => {
  const target = await findMember(workspaceId, memberId);
  assertCanManage(actor, target);
  const user = await prisma.user.findUnique({ where: { id: target.userId }, select: { name: true } });
  await detachMember(workspaceId, target.userId);
  await activity.log({ workspaceId, actorId: actor.userId, action: 'member.removed', entityType: 'member', entityId: target.userId, metadata: { name: user?.name } });
  realtime.toWorkspace(workspaceId, 'member:removed', { userId: target.userId });
  const ws = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { name: true } });
  await notifications.notify(target.userId, { type: 'member.removed', title: `You were removed from ${ws.name}` });
  realtime.toUser(target.userId, 'workspace:removed', { id: workspaceId });
};

const leave = async (workspaceId, membership) => {
  if (membership.role === 'OWNER') throw AppError.badRequest('The owner cannot leave. Delete the workspace instead.');
  const user = await prisma.user.findUnique({ where: { id: membership.userId }, select: { name: true } });
  await detachMember(workspaceId, membership.userId);
  await activity.log({ workspaceId, actorId: membership.userId, action: 'member.left', entityType: 'member', entityId: membership.userId, metadata: { name: user?.name } });
  realtime.toWorkspace(workspaceId, 'member:removed', { userId: membership.userId });
};

module.exports = { list, create, get, update, remove, listMembers, updateMemberRole, removeMember, leave };
