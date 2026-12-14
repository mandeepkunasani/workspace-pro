const router = require('express').Router();
const { z } = require('zod');
const c = require('../controllers/billing.controller');
const v = require('../validators/billing.validators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

router.get('/plans', c.plans);
router.use(requireAuth);
router.get('/overview', c.overview);
router.post('/checkout', validate({ body: v.checkout }), c.checkout);
router.post('/verify', validate({ body: v.verify }), c.verify);
router.post('/change-plan', validate({ body: v.changePlan }), c.changePlan);
router.post('/cancel', validate({ body: v.cancel }), c.cancel);
router.post('/cancel-scheduled-change', c.cancelScheduledChange);
router.get('/payments', c.payments);
router.get('/invoices', c.invoices);
router.get('/invoices/:id/pdf', validate({ params: z.object({ id: z.uuid() }) }), c.invoicePdf);

module.exports = router;
