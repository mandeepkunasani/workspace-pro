const fs = require('fs/promises');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { userSelect } = require('../utils/helpers');
const activity = require('./activity.service');
const notifications = require('./notification.service');
const realtime = require('./realtime');
const plans = require('./plan.service');
const { resolveStoragePath, verifySignature } = require('../middleware/upload');

const STEP = 1024;
const taskInclude = {
  assignee: { select: userSelect },
  createdBy: { select: userSelect },
  _count: { select: { comments: true, attachments: true } },
};

const assertAssignable = async (workspaceId, assigneeId) => {
  if (!assigneeId) return;
  const m = await prisma.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId, userId: assigneeId } } });
  if (!m) throw AppError.badRequest('The assignee must be a member of this workspace', 'INVALID_ASSIGNEE');
};

const notifyAssignment = async (task, project, actor) => {
  if (!task.assigneeId || task.assigneeId === actor.id) return;
  await notifications.notify(task.assigneeId, {
    type: 'task.assigned', title: `${actor.name} assigned you "${task.title}"`, body: project.name,
    link: `/projects/${project.id}?task=${task.id}`, data: { taskId: task.id, projectId: project.id },
  });
};

const list = (projectId, filters = {}) => prisma.task.findMany({
  where: {
    projectId,
    ...(filters.assigneeId ? { assigneeId: filters.assigneeId } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.search ? { title: { contains: filters.search, mode: 'insensitive' } } : {}),
  },
  include: taskInclude,
  orderBy: [{ status: 'asc' }, { position: 'asc' }],
});

// Tasks assigned to the user across all their workspaces
const listMine = (userId) => prisma.task.findMany({
  where: { assigneeId: userId, status: { not: 'COMPLETED' }, project: { workspace: { members: { some: { userId } } } } },
  include: { ...taskInclude, project: { select: { id: true, name: true, color: true, workspaceId: true } } },
  orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
  take: 50,
});

const get = (taskId) => prisma.task.findUnique({
  where: { id: taskId },
  include: {
    ...taskInclude,
    project: { select: { id: true, name: true, workspaceId: true } },
    comments: { include: { author: { select: userSelect } }, orderBy: { createdAt: 'asc' } },
    attachments: { include: { uploadedBy: { select: userSelect } }, orderBy: { createdAt: 'desc' } },
  },
});

const create = async (project, actor, data) => {
  await assertAssignable(project.workspaceId, data.assigneeId);
  const status = data.status || 'TODO';
  const last = await prisma.task.findFirst({ where: { projectId: project.id, status }, orderBy: { position: 'desc' }, select: { position: true } });
  const task = await prisma.task.create({
    data: { ...data, status, projectId: project.id, createdById: actor.id, position: (last?.position ?? 0) + STEP, completedAt: status === 'COMPLETED' ? new Date() : null },
    include: taskInclude,
  });
  await activity.log({ workspaceId: project.workspaceId, projectId: project.id, actorId: actor.id, action: 'task.created', entityType: 'task', entityId: task.id, metadata: { title: task.title } });
  await notifyAssignment(task, project, actor);
  realtime.toWorkspace(project.workspaceId, 'task:created', task);
  return task;
};

const update = async (task, project, actor, data) => {
  if (data.assigneeId !== undefined) await assertAssignable(project.workspaceId, data.assigneeId);
  const patch = { ...data };
  if (data.status && data.status !== task.status) {
    patch.completedAt = data.status === 'COMPLETED' ? new Date() : null;
    const last = await prisma.task.findFirst({ where: { projectId: project.id, status: data.status }, orderBy: { position: 'desc' }, select: { position: true } });
    patch.position = (last?.position ?? 0) + STEP;
  }
  const updated = await prisma.task.update({ where: { id: task.id }, data: patch, include: taskInclude });

  let action = 'task.updated';
  if (data.status && data.status !== task.status) action = data.status === 'COMPLETED' ? 'task.completed' : 'task.status_changed';
  else if (data.assigneeId !== undefined && data.assigneeId !== task.assigneeId) action = 'task.assigned';
  await activity.log({
    workspaceId: project.workspaceId, projectId: project.id, actorId: actor.id, action, entityType: 'task', entityId: task.id,
    metadata: { title: updated.title, from: task.status, to: updated.status, assignee: updated.assignee?.name },
  });
  if (data.assigneeId && data.assigneeId !== task.assigneeId) await notifyAssignment(updated, project, actor);
  realtime.toWorkspace(project.workspaceId, 'task:updated', updated);
  return updated;
};

// Server-authoritative ordering: client sends target column + index, server computes a fractional position.
const move = async (task, project, actor, { status, index }) => {
  const column = await prisma.task.findMany({
    where: { projectId: project.id, status, NOT: { id: task.id } }, orderBy: { position: 'asc' }, select: { id: true, position: true },
  });
  const i = Math.max(0, Math.min(index, column.length));
  const before = column[i - 1]?.position;
  const after = column[i]?.position;
  let position;
  if (before === undefined && after === undefined) position = STEP;
  else if (before === undefined) position = after - STEP;
  else if (after === undefined) position = before + STEP;
  else position = (before + after) / 2;

  if (before !== undefined && after !== undefined && after - before < 1e-6) {
    // Positions have converged after many moves: renumber the column
    const ordered = [...column.slice(0, i), { id: task.id }, ...column.slice(i)];
    await prisma.$transaction(ordered.map((t, n) => prisma.task.update({ where: { id: t.id }, data: { position: (n + 1) * STEP } })));
    position = (i + 1) * STEP;
  }

  const statusChanged = status !== task.status;
  const updated = await prisma.task.update({
    where: { id: task.id },
    data: { status, position, ...(statusChanged ? { completedAt: status === 'COMPLETED' ? new Date() : null } : {}) },
    include: taskInclude,
  });
  if (statusChanged) {
    await activity.log({
      workspaceId: project.workspaceId, projectId: project.id, actorId: actor.id,
      action: status === 'COMPLETED' ? 'task.completed' : 'task.status_changed', entityType: 'task', entityId: task.id,
      metadata: { title: task.title, from: task.status, to: status },
    });
  }
  realtime.toWorkspace(project.workspaceId, 'task:updated', updated);
  return updated;
};

const remove = async (task, project, actor) => {
  const attachments = await prisma.attachment.findMany({ where: { taskId: task.id }, select: { storageKey: true } });
  await prisma.task.delete({ where: { id: task.id } });
  await Promise.all(attachments.map((a) => fs.unlink(resolveStoragePath(a.storageKey)).catch(() => {})));
  await activity.log({ workspaceId: project.workspaceId, projectId: project.id, actorId: actor.id, action: 'task.deleted', entityType: 'task', entityId: task.id, metadata: { title: task.title } });
  realtime.toWorkspace(project.workspaceId, 'task:deleted', { id: task.id, projectId: project.id });
};

// ── Comments ──
const addComment = async (task, project, actor, body) => {
  const comment = await prisma.taskComment.create({ data: { taskId: task.id, authorId: actor.id, body }, include: { author: { select: userSelect } } });
  await activity.log({ workspaceId: project.workspaceId, projectId: project.id, actorId: actor.id, action: 'comment.created', entityType: 'task', entityId: task.id, metadata: { title: task.title } });
  const recipients = new Set([task.assigneeId, task.createdById].filter((id) => id && id !== actor.id));
  await Promise.all([...recipients].map((uid) => notifications.notify(uid, {
    type: 'comment.created', title: `${actor.name} commented on "${task.title}"`, body: body.slice(0, 140),
    link: `/projects/${project.id}?task=${task.id}`, data: { taskId: task.id },
  })));
  realtime.toWorkspace(project.workspaceId, 'comment:created', { ...comment, projectId: project.id });
  return comment;
};

const deleteComment = async (commentId, task, membership, actor) => {
  const comment = await prisma.taskComment.findFirst({ where: { id: commentId, taskId: task.id } });
  if (!comment) throw AppError.notFound('Comment not found');
  if (comment.authorId !== actor.id && !['OWNER', 'ADMIN'].includes(membership.role)) throw AppError.forbidden('You can only delete your own comments');
  await prisma.taskComment.delete({ where: { id: commentId } });
  realtime.toWorkspace(task.project.workspaceId, 'comment:deleted', { id: commentId, taskId: task.id });
};

// ── Attachments ──
const addAttachment = async (task, project, actor, file) => {
  const discard = () => fs.unlink(file.path).catch(() => {});
  try {
    if (!verifySignature(file.path, file.originalname)) throw AppError.badRequest('File content does not match its extension', 'UPLOAD_TYPE');
    const workspace = await prisma.workspace.findUnique({ where: { id: project.workspaceId } });
    await plans.assertStorage(workspace, file.size);
  } catch (e) { await discard(); throw e; }

  const attachment = await prisma.attachment.create({
    data: { taskId: task.id, uploadedById: actor.id, fileName: file.originalname.slice(0, 200), mimeType: file.mimetype, size: file.size, storageKey: file.filename },
    include: { uploadedBy: { select: userSelect } },
  });
  await activity.log({ workspaceId: project.workspaceId, projectId: project.id, actorId: actor.id, action: 'attachment.added', entityType: 'task', entityId: task.id, metadata: { title: task.title, file: attachment.fileName } });
  realtime.toWorkspace(project.workspaceId, 'attachment:created', { ...attachment, projectId: project.id });
  return attachment;
};

const getAttachment = async (attachmentId) => {
  const a = await prisma.attachment.findUnique({ where: { id: attachmentId }, include: { task: { include: { project: true } } } });
  if (!a) throw AppError.notFound('Attachment not found');
  return a;
};

const deleteAttachment = async (attachment, membership, actor) => {
  if (attachment.uploadedById !== actor.id && !['OWNER', 'ADMIN'].includes(membership.role)) throw AppError.forbidden('You can only delete your own uploads');
  await prisma.attachment.delete({ where: { id: attachment.id } });
  await fs.unlink(resolveStoragePath(attachment.storageKey)).catch(() => {});
  realtime.toWorkspace(attachment.task.project.workspaceId, 'attachment:deleted', { id: attachment.id, taskId: attachment.taskId });
};

module.exports = { list, listMine, get, create, update, move, remove, addComment, deleteComment, addAttachment, getAttachment, deleteAttachment };
