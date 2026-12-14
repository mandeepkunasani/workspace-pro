const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

const RANK = { VIEWER: 0, MEMBER: 1, ADMIN: 2, OWNER: 3 };
const hasRole = (role, min) => RANK[role] >= RANK[min];

const getMembership = (workspaceId, userId) =>
  prisma.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId, userId } } });

// Throws 404 (not 403) for non-members so workspace IDs cannot be probed.
const assertMember = async (workspaceId, userId, minRole = 'VIEWER') => {
  const m = await getMembership(workspaceId, userId);
  if (!m) throw AppError.notFound('Workspace not found');
  if (!hasRole(m.role, minRole)) throw AppError.forbidden(`This action requires the ${minRole.toLowerCase()} role or higher`);
  return m;
};

// Express middleware: requires membership of :workspaceId with at least minRole
const workspaceRole = (minRole = 'VIEWER') => async (req, _res, next) => {
  req.membership = await assertMember(req.params.workspaceId, req.user.id, minRole);
  next();
};

const loadProject = async (projectId, userId, minRole = 'VIEWER') => {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound('Project not found');
  const membership = await assertMember(project.workspaceId, userId, minRole);
  return { project, membership };
};

const loadTask = async (taskId, userId, minRole = 'VIEWER') => {
  const task = await prisma.task.findUnique({ where: { id: taskId }, include: { project: true } });
  if (!task) throw AppError.notFound('Task not found');
  const membership = await assertMember(task.project.workspaceId, userId, minRole);
  return { task, project: task.project, membership };
};

module.exports = { RANK, hasRole, getMembership, assertMember, workspaceRole, loadProject, loadTask };
