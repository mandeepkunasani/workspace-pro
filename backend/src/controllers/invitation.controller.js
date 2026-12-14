const invitations = require('../services/invitation.service');

module.exports = {
  mine: async (req, res) => res.json({ items: await invitations.listForUser(req.user) }),
  byToken: async (req, res) => res.json({ invitation: await invitations.getByToken(req.user, req.params.token) }),
  acceptById: async (req, res) => res.json(await invitations.respond(req.user, { id: req.params.id }, true)),
  rejectById: async (req, res) => res.json(await invitations.respond(req.user, { id: req.params.id }, false)),
  acceptByToken: async (req, res) => res.json(await invitations.respond(req.user, { token: req.params.token }, true)),
  rejectByToken: async (req, res) => res.json(await invitations.respond(req.user, { token: req.params.token }, false)),
};
