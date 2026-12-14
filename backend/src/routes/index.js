const router = require('express').Router();
const { authRouter, usersRouter } = require('./auth.routes');
const { projectsRouter, tasksRouter, attachmentsRouter } = require('./project.routes');
const { notificationsRouter, analyticsRouter } = require('./notification.routes');
const authController = require('../controllers/auth.controller');
const prisma = require('../config/prisma');

router.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: 'ok', time: new Date().toISOString() });
});
router.get('/config', authController.config);
router.use('/auth', authRouter);
router.use('/users', usersRouter);
router.use('/workspaces', require('./workspace.routes'));
router.use('/invitations', require('./invitation.routes'));
router.use('/projects', projectsRouter);
router.use('/tasks', tasksRouter);
router.use('/attachments', attachmentsRouter);
router.use('/notifications', notificationsRouter);
router.use('/analytics', analyticsRouter);
router.use('/billing', require('./billing.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;
