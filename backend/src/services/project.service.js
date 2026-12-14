const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { userSelect } = require('../utils/helpers');
const plans = require('./plan.service');
const activity = require('./activity.service');
const realtime = require('./realtime');

const withProgress = (project, counts) => {
  const c = counts[project.id] || { TODO: 0, IN_PROGRESS: 0, COMPLETED: 0 };
  const total = c.TODO + c.IN_PROGRESS + c.COMPLETED;
  return { ...project, taskCounts: { ...c, total }, progress: total ? Math.round((c.COMPLETED / total) * 100) : 0 };
};

const countsFor = async (projectIds) => {
  if (!projectIds.length) return {};
  const rows = await prisma.task.groupBy({ by: ['projectId', 'status'], where: { projectId: { in: projectIds } }, _count: { _all: true } });
  const counts = {};
  for (const r of rows) {
    counts[r.projectId] ||= { TODO: 0, IN_PROGRESS: 0, COMPLETED: 0 };
    counts[r.projectId][r.status] = r._count._all;
  }
  return counts;
};

const list = async (workspaceId, { status } = {}) => {
  const projects = await prisma.project.findMany({
    where: { workspaceId, ...(status ? { status } : {}) },
    include: { createdBy: { select: userSelect } },
    orderBy: { createdAt: 'desc' },
  });
  const counts = await countsFor(projects.map((p) => p.id));
  return projects.map((p) => withProgress(p, counts));
};

const get = async (project) => {
  const full = await prisma.project.findUnique({ where: { id: project.id }, include: { createdBy: { select: userSelect }, workspace: { select: { id: true, name: true } } } });
  return withProgress(full, await countsFor([project.id]));
};

const create = async (workspaceId, actorId, data) => {
  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
  await plans.assertCanCreateProject(workspace);
  const project = await prisma.project.create({ data: { ...data, workspaceId, createdById: actorId }, include: { createdBy: { select: userSelect } } });
  await activity.log({ workspaceId, projectId: project.id, actorId, action: 'project.created', entityType: 'project', entityId: project.id, metadata: { name: project.name } });
  const result = withProgress(project, {});
  realtime.toWorkspace(workspaceId, 'project:created', result);
  return result;
};

const update = async (project, actorId, data) => {
  const updated = await prisma.project.update({ where: { id: project.id }, data });
  const action = data.status && data.status !== project.status ? `project.${data.status.toLowerCase()}` : 'project.updated';
  await activity.log({ workspaceId: project.workspaceId, projectId: project.id, actorId, action, entityType: 'project', entityId: project.id, metadata: { name: updated.name } });
  const result = await get(updated);
  realtime.toWorkspace(project.workspaceId, 'project:updated', result);
  return result;
};

const remove = async (project, actorId) => {
  await prisma.project.delete({ where: { id: project.id } });
  await activity.log({ workspaceId: project.workspaceId, actorId, action: 'project.deleted', entityType: 'project', entityId: project.id, metadata: { name: project.name } });
  realtime.toWorkspace(project.workspaceId, 'project:deleted', { id: project.id });
};

module.exports = { list, get, create, update, remove, countsFor };
