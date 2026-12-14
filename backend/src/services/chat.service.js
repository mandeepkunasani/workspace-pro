const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { userSelect } = require('../utils/helpers');
const plans = require('./plan.service');
const realtime = require('./realtime');

const assertChatEnabled = async (workspaceId) => {
  const ws = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { ownerId: true } });
  const plan = await plans.getEffectivePlan(ws.ownerId);
  if (plan.code === 'FREE') throw AppError.paymentRequired('Team chat is available on Pro and Enterprise plans', 'PLAN_FEATURE');
};

const list = async (workspaceId, { before, take = 50 }) => {
  await assertChatEnabled(workspaceId);
  const items = await prisma.chatMessage.findMany({
    where: { workspaceId, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
    include: { author: { select: userSelect } }, orderBy: { createdAt: 'desc' }, take,
  });
  return items.reverse();
};

const send = async (workspaceId, authorId, body) => {
  await assertChatEnabled(workspaceId);
  const msg = await prisma.chatMessage.create({ data: { workspaceId, authorId, body }, include: { author: { select: userSelect } } });
  realtime.toWorkspace(workspaceId, 'chat:message', msg);
  return msg;
};

module.exports = { list, send, assertChatEnabled };
