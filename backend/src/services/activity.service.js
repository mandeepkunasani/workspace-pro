const prisma = require('../config/prisma');
const realtime = require('./realtime');
const { userSelect } = require('../utils/helpers');

const log = async ({ workspaceId, projectId, actorId, action, entityType, entityId, metadata }) => {
  const entry = await prisma.activityLog.create({
    data: { workspaceId, projectId, actorId, action, entityType, entityId, metadata },
    include: { actor: { select: userSelect } },
  });
  if (workspaceId) realtime.toWorkspace(workspaceId, 'activity:new', entry);
  return entry;
};

const list = ({ workspaceId, projectId, cursor, take = 30 }) => prisma.activityLog.findMany({
  where: { workspaceId, ...(projectId ? { projectId } : {}) },
  include: { actor: { select: userSelect }, project: { select: { id: true, name: true } } },
  orderBy: { createdAt: 'desc' },
  take,
  ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
});

module.exports = { log, list };
