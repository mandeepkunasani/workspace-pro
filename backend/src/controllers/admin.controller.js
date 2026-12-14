const admin = require('../services/admin.service');
const analytics = require('../services/analytics.service');
const plans = require('../services/plan.service');
const billing = require('../services/billing.service');

module.exports = {
  analytics: async (_req, res) => res.json(await analytics.platform()),
  users: async (req, res) => res.json(await admin.listUsers(req.validatedQuery)),
  user: async (req, res) => res.json({ user: await admin.getUser(req.params.id) }),
  block: async (req, res) => res.json({ user: await admin.setBlocked(req.user.id, req.params.id, true) }),
  unblock: async (req, res) => res.json({ user: await admin.setBlocked(req.user.id, req.params.id, false) }),
  subscriptions: async (req, res) => res.json(await admin.listSubscriptions(req.validatedQuery)),
  transactions: async (req, res) => res.json(await admin.listTransactions(req.validatedQuery)),
  plans: async (_req, res) => res.json({ items: await plans.listPlans(true) }),
  updatePlan: async (req, res) => res.json({ plan: await admin.updatePlan(req.user.id, req.params.id, req.body) }),
  syncPlans: async (_req, res) => res.json({ created: await billing.syncRazorpayPlans() }),
  workspaces: async (req, res) => res.json(await admin.listWorkspaces(req.validatedQuery)),
  activity: async (req, res) => res.json(await admin.listActivity(req.validatedQuery)),
  report: async (req, res) => {
    const { type, from, to } = req.validatedQuery;
    const csv = await admin.report(type, { from, to });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="workspace-pro-${type}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(`﻿${csv}`);
  },
};
