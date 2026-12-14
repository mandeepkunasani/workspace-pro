const billing = require('../services/billing.service');
const plans = require('../services/plan.service');
const invoicesSvc = require('../services/invoice.service');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

module.exports = {
  plans: async (_req, res) => res.json({ items: (await plans.listPlans()).map(({ razorpayPlanIdMonthly, razorpayPlanIdYearly, ...p }) => p) }),
  overview: async (req, res) => {
    const data = await billing.overview(req.user.id);
    data.plans = data.plans.map(({ razorpayPlanIdMonthly, razorpayPlanIdYearly, ...p }) => p);
    res.json(data);
  },
  checkout: async (req, res) => res.status(201).json(await billing.startCheckout(req.user, req.body)),
  verify: async (req, res) => res.json({ subscription: await billing.verifyCheckout(req.user, req.body) }),
  changePlan: async (req, res) => res.json(await billing.changePlan(req.user, req.body)),
  cancel: async (req, res) => res.json(await billing.cancel(req.user, req.body)),
  cancelScheduledChange: async (req, res) => res.json({ subscription: await billing.cancelScheduledChange(req.user) }),
  payments: async (req, res) => res.json({ items: await billing.listPayments(req.user.id) }),
  invoices: async (req, res) => res.json({ items: await billing.listInvoices(req.user.id) }),
  invoicePdf: async (req, res) => {
    const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id }, include: { user: true } });
    // Owners can download their invoices; admins can download any
    if (!invoice || (invoice.userId !== req.user.id && req.user.role !== 'ADMIN')) throw AppError.notFound('Invoice not found');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.number}.pdf"`);
    invoicesSvc.renderPdf(invoice, invoice.user, res);
  },
  webhook: async (req, res) => {
    const result = await billing.processWebhook(req.body, req.get('x-razorpay-signature'), req.get('x-razorpay-event-id'));
    res.json({ ok: true, ...result });
  },
};
