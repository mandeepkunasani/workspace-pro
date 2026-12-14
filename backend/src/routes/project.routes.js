const express = require('express');
const c = require('../controllers/project.controller');
const v = require('../validators/workspace.validators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const projects = express.Router();
projects.use(requireAuth);
projects.get('/:projectId', validate({ params: v.projectParams }), c.get);
projects.patch('/:projectId', validate({ params: v.projectParams, body: v.projectUpdate }), c.update);
projects.delete('/:projectId', validate({ params: v.projectParams }), c.remove);
projects.get('/:projectId/tasks', validate({ params: v.projectParams, query: v.taskListQuery }), c.listTasks);
projects.post('/:projectId/tasks', validate({ params: v.projectParams, body: v.taskCreate }), c.createTask);

const tasks = express.Router();
tasks.use(requireAuth);
tasks.get('/mine', c.myTasks);
tasks.get('/:taskId', validate({ params: v.taskParams }), c.getTask);
tasks.patch('/:taskId', validate({ params: v.taskParams, body: v.taskUpdate }), c.updateTask);
tasks.post('/:taskId/move', validate({ params: v.taskParams, body: v.taskMove }), c.moveTask);
tasks.delete('/:taskId', validate({ params: v.taskParams }), c.removeTask);
tasks.post('/:taskId/comments', validate({ params: v.taskParams, body: v.comment }), c.addComment);
tasks.delete('/:taskId/comments/:commentId', validate({ params: v.commentParams }), c.deleteComment);
tasks.post('/:taskId/attachments', validate({ params: v.taskParams }), upload.single('file'), c.upload);

const attachments = express.Router();
attachments.use(requireAuth);
attachments.get('/:attachmentId/download', validate({ params: v.attachmentParams }), c.download);
attachments.delete('/:attachmentId', validate({ params: v.attachmentParams }), c.deleteAttachment);

module.exports = { projectsRouter: projects, tasksRouter: tasks, attachmentsRouter: attachments };
