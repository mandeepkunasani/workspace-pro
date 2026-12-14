const notifications = require('../services/notification.service');
const analytics = require('../services/analytics.service');

module.exports = {
  list: async (req, res) => res.json(await notifications.list(req.user.id, { unreadOnly: req.query.unread === 'true' })),
  read: async (req, res) => { await notifications.markRead(req.user.id, req.params.id); res.json({ ok: true }); },
  readAll: async (req, res) => { await notifications.markAllRead(req.user.id); res.json({ ok: true }); },
  remove: async (req, res) => { await notifications.remove(req.user.id, req.params.id); res.json({ ok: true }); },
  personalAnalytics: async (req, res) => res.json(await analytics.personal(req.user.id)),
};
