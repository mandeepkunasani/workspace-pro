const router = require('express').Router();
const { z } = require('zod');
const c = require('../controllers/invitation.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const idP = validate({ params: z.object({ id: z.uuid() }) });
const tokenP = validate({ params: z.object({ token: z.string().min(10).max(200) }) });

router.use(requireAuth);
router.get('/', c.mine);
router.get('/token/:token', tokenP, c.byToken);
router.post('/token/:token/accept', tokenP, c.acceptByToken);
router.post('/token/:token/reject', tokenP, c.rejectByToken);
router.post('/:id/accept', idP, c.acceptById);
router.post('/:id/reject', idP, c.rejectById);

module.exports = router;
