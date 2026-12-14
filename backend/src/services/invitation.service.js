const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { randomToken, sha256 } = require('../utils/crypto');
const { userSelect } = require('../utils/helpers');
const plans = require('./plan.service');
const email = require('./email.service');
const activity = require('./activity.service');
const notifications = require('./notification.service');
const realtime = require('./realtime');

const INVITE_TTL_MS = 7 * 864e5;
const inviteInclude = { workspace: { select: { id: true, name: true, description: true } }, invitedBy: { select: userSelect } };
const clean = ({ tokenHash, ...rest }) => rest;

const create = async (workspaceId, actor, { email: rawEmail, role }) => {
  const inviteEmail = rawEmail.toLowerCase();
  if (role === 'ADMIN' && actor.role !== 'OWNER') throw AppError.forbidden('Only the owner can invite admins');
  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
  const existingMember = await prisma.workspaceMember.findFirst({ where: { workspaceId, user: { email: inviteEmail } } });
  if (existingMember) throw AppError.conflict('This person is already a member of the workspace', 'ALREADY_MEMBER');

  // Re-inviting replaces the previous pending invitation (and doesn't double-count the seat)
  await prisma.invitation.updateMany({ where: { workspaceId, email: inviteEmail, status: 'PENDING' }, data: { status: 'REVOKED', respondedAt: new Date() } });
  await plans.assertCanAddMember(workspace);

  const token = randomToken(32);
  const invitation = await prisma.invitation.create({
    data: { workspaceId, email: inviteEmail, role, invitedById: actor.userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
    include: inviteInclude,
  });
  const inviter = invitation.invitedBy;
  await email.sendInvitation(inviteEmail, { workspaceName: workspace.name, inviterName: inviter.name, role, token });

  const invitee = await prisma.user.findUnique({ where: { email: inviteEmail } });
  if (invitee) {
    await notifications.notify(invitee.id, {
      type: 'invitation.received', title: `${inviter.name} invited you to ${workspace.name}`,
      body: `Join as ${role.toLowerCase()}`, link: '/invitations', data: { invitationId: invitation.id },
    });
    realtime.toUser(invitee.id, 'invitation:new', clean(invitation));
  }
  await activity.log({ workspaceId, actorId: actor.userId, action: 'invitation.sent', entityType: 'invitation', entityId: invitation.id, metadata: { email: inviteEmail, role } });
  return { invitation: clean(invitation), ...(env.isTest ? { token } : {}) };
};

const listForWorkspace = async (workspaceId) => (await prisma.invitation.findMany({
  where: { workspaceId, status: 'PENDING', expiresAt: { gt: new Date() } }, include: inviteInclude, orderBy: { createdAt: 'desc' },
})).map(clean);

const listForUser = async (user) => (await prisma.invitation.findMany({
  where: { email: user.email, status: 'PENDING', expiresAt: { gt: new Date() } }, include: inviteInclude, orderBy: { createdAt: 'desc' },
})).map(clean);

const revoke = async (workspaceId, invitationId) => {
  const { count } = await prisma.invitation.updateMany({ where: { id: invitationId, workspaceId, status: 'PENDING' }, data: { status: 'REVOKED', respondedAt: new Date() } });
  if (!count) throw AppError.notFound('Invitation not found');
};

const findForUser = async (user, { id, token }) => {
  const inv = await prisma.invitation.findUnique({ where: id ? { id } : { tokenHash: sha256(String(token)) }, include: inviteInclude });
  // Invitations are bound to the invited email address
  if (!inv || inv.email !== user.email) throw AppError.notFound('Invitation not found');
  return inv;
};

const getByToken = async (user, token) => clean(await findForUser(user, { token }));

const respond = async (user, ref, accept) => {
  const inv = await findForUser(user, ref);
  if (inv.status !== 'PENDING') throw AppError.badRequest(`This invitation was already ${inv.status.toLowerCase()}`, 'INVITATION_CLOSED');
  if (inv.expiresAt < new Date()) throw AppError.badRequest('This invitation has expired', 'INVITATION_EXPIRED');
  if (accept && !user.emailVerified) throw AppError.forbidden('Verify your email address before joining a workspace', 'EMAIL_NOT_VERIFIED');

  const { count } = await prisma.invitation.updateMany({
    where: { id: inv.id, status: 'PENDING' }, data: { status: accept ? 'ACCEPTED' : 'REJECTED', respondedAt: new Date() },
  });
  if (!count) throw AppError.conflict('Invitation already handled');

  if (accept) {
    const member = await prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: inv.workspaceId, userId: user.id } },
      create: { workspaceId: inv.workspaceId, userId: user.id, role: inv.role },
      update: {},
      include: { user: { select: userSelect } },
    });
    realtime.toWorkspace(inv.workspaceId, 'member:added', member);
  }
  await activity.log({
    workspaceId: inv.workspaceId, actorId: user.id, action: accept ? 'invitation.accepted' : 'invitation.rejected',
    entityType: 'invitation', entityId: inv.id, metadata: { name: user.name, email: user.email },
  });
  await notifications.notify(inv.invitedById, {
    type: accept ? 'invitation.accepted' : 'invitation.rejected',
    title: `${user.name} ${accept ? 'joined' : 'declined to join'} ${inv.workspace.name}`,
    link: `/workspaces/${inv.workspaceId}/members`,
  });
  return { workspaceId: inv.workspaceId, status: accept ? 'ACCEPTED' : 'REJECTED' };
};

module.exports = { create, listForWorkspace, listForUser, revoke, getByToken, respond };
