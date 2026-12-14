const router = require('express').Router();
const { z } = require('zod');
const c = require('../controllers/notification.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const idP = validate({ params: z.object({ id: z.uuid() }) });
router.use(requireAuth);
router.get('/', c.list);
router.post('/read-all', c.readAll);
router.post('/:id/read', idP, c.read);
router.delete('/:id', idP, c.remove);

const analytics = require('express').Router();
analytics.get('/me', requireAuth, c.personalAnalytics);

module.exports = { notificationsRouter: router, analyticsRouter: analytics };
