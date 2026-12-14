const path = require('path');
const projects = require('../services/project.service');
const tasks = require('../services/task.service');
const AppError = require('../utils/AppError');
const { loadProject, loadTask, assertMember } = require('../middleware/workspaceAccess');
const { resolveStoragePath } = require('../middleware/upload');

module.exports = {
  // Projects
  get: async (req, res) => {
    const { project, membership } = await loadProject(req.params.projectId, req.user.id);
    res.json({ project: await projects.get(project), myRole: membership.role });
  },
  update: async (req, res) => {
    const { project } = await loadProject(req.params.projectId, req.user.id, 'MEMBER');
    res.json({ project: await projects.update(project, req.user.id, req.body) });
  },
  remove: async (req, res) => {
    const { project } = await loadProject(req.params.projectId, req.user.id, 'ADMIN');
    await projects.remove(project, req.user.id);
    res.json({ ok: true });
  },

  // Tasks
  listTasks: async (req, res) => {
    const { project } = await loadProject(req.params.projectId, req.user.id);
    res.json({ items: await tasks.list(project.id, req.validatedQuery) });
  },
  createTask: async (req, res) => {
    const { project } = await loadProject(req.params.projectId, req.user.id, 'MEMBER');
    res.status(201).json({ task: await tasks.create(project, req.user, req.body) });
  },
  myTasks: async (req, res) => res.json({ items: await tasks.listMine(req.user.id) }),
  getTask: async (req, res) => {
    const { task, membership } = await loadTask(req.params.taskId, req.user.id);
    res.json({ task: await tasks.get(task.id), myRole: membership.role });
  },
  updateTask: async (req, res) => {
    const { task, project } = await loadTask(req.params.taskId, req.user.id, 'MEMBER');
    res.json({ task: await tasks.update(task, project, req.user, req.body) });
  },
  moveTask: async (req, res) => {
    const { task, project } = await loadTask(req.params.taskId, req.user.id, 'MEMBER');
    res.json({ task: await tasks.move(task, project, req.user, req.body) });
  },
  removeTask: async (req, res) => {
    const { task, project } = await loadTask(req.params.taskId, req.user.id, 'MEMBER');
    await tasks.remove(task, project, req.user);
    res.json({ ok: true });
  },

  // Comments
  addComment: async (req, res) => {
    const { task, project } = await loadTask(req.params.taskId, req.user.id, 'MEMBER');
    res.status(201).json({ comment: await tasks.addComment(task, project, req.user, req.body.body) });
  },
  deleteComment: async (req, res) => {
    const { task, membership } = await loadTask(req.params.taskId, req.user.id, 'MEMBER');
    await tasks.deleteComment(req.params.commentId, task, membership, req.user);
    res.json({ ok: true });
  },

  // Attachments
  upload: async (req, res) => {
    if (!req.file) throw AppError.badRequest('No file uploaded. Send it as multipart field "file".');
    let ctx;
    try {
      ctx = await loadTask(req.params.taskId, req.user.id, 'MEMBER');
    } catch (e) {
      require('fs').unlink(req.file.path, () => {});
      throw e;
    }
    res.status(201).json({ attachment: await tasks.addAttachment(ctx.task, ctx.project, req.user, req.file) });
  },
  download: async (req, res) => {
    const attachment = await tasks.getAttachment(req.params.attachmentId);
    await assertMember(attachment.task.project.workspaceId, req.user.id);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.download(resolveStoragePath(attachment.storageKey), path.basename(attachment.fileName), { headers: { 'Content-Type': attachment.mimeType } });
  },
  deleteAttachment: async (req, res) => {
    const attachment = await tasks.getAttachment(req.params.attachmentId);
    const membership = await assertMember(attachment.task.project.workspaceId, req.user.id, 'MEMBER');
    await tasks.deleteAttachment(attachment, membership, req.user);
    res.json({ ok: true });
  },
};
