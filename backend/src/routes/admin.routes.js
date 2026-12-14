const router = require('express').Router();
const { z } = require('zod');
const c = require('../controllers/admin.controller');
const v = require('../validators/billing.validators');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const idP = validate({ params: z.object({ id: z.uuid() }) });
const listQ = validate({ query: v.adminListQuery });

// Every admin endpoint is authorised server-side
router.use(requireAuth, requireAdmin);
router.get('/analytics', c.analytics);
router.get('/users', listQ, c.users);
router.get('/users/:id', idP, c.user);
router.post('/users/:id/block', idP, c.block);
router.post('/users/:id/unblock', idP, c.unblock);
router.get('/subscriptions', listQ, c.subscriptions);
router.get('/transactions', listQ, c.transactions);
router.get('/plans', c.plans);
router.patch('/plans/:id', idP, validate({ body: v.planUpdate }), c.updatePlan);
router.post('/plans/sync', c.syncPlans);
router.get('/workspaces', listQ, c.workspaces);
router.get('/activity', listQ, c.activity);
router.get('/reports', validate({ query: v.reportQuery }), c.report);

module.exports = router;
