const workspaces = require('../services/workspace.service');
const invitations = require('../services/invitation.service');
const projects = require('../services/project.service');
const activity = require('../services/activity.service');
const analytics = require('../services/analytics.service');
const chat = require('../services/chat.service');

module.exports = {
  list: async (req, res) => res.json({ items: await workspaces.list(req.user.id) }),
  create: async (req, res) => res.status(201).json({ workspace: await workspaces.create(req.user.id, req.body) }),
  get: async (req, res) => res.json({ workspace: await workspaces.get(req.params.workspaceId, req.membership) }),
  update: async (req, res) => res.json({ workspace: await workspaces.update(req.params.workspaceId, req.user.id, req.body) }),
  remove: async (req, res) => { await workspaces.remove(req.params.workspaceId); res.json({ ok: true }); },

  members: async (req, res) => res.json({ items: await workspaces.listMembers(req.params.workspaceId) }),
  updateMember: async (req, res) => res.json({ member: await workspaces.updateMemberRole(req.params.workspaceId, req.membership, req.params.memberId, req.body.role) }),
  removeMember: async (req, res) => { await workspaces.removeMember(req.params.workspaceId, req.membership, req.params.memberId); res.json({ ok: true }); },
  leave: async (req, res) => { await workspaces.leave(req.params.workspaceId, req.membership); res.json({ ok: true }); },

  invitations: async (req, res) => res.json({ items: await invitations.listForWorkspace(req.params.workspaceId) }),
  invite: async (req, res) => res.status(201).json(await invitations.create(req.params.workspaceId, req.membership, req.body)),
  revokeInvitation: async (req, res) => { await invitations.revoke(req.params.workspaceId, req.params.invitationId); res.json({ ok: true }); },

  projects: async (req, res) => res.json({ items: await projects.list(req.params.workspaceId, req.validatedQuery) }),
  createProject: async (req, res) => res.status(201).json({ project: await projects.create(req.params.workspaceId, req.user.id, req.body) }),

  activity: async (req, res) => res.json({ items: await activity.list({ workspaceId: req.params.workspaceId, ...req.validatedQuery }) }),
  analytics: async (req, res) => res.json(await analytics.workspace(req.params.workspaceId)),

  chatHistory: async (req, res) => res.json({ items: await chat.list(req.params.workspaceId, req.validatedQuery) }),
  chatSend: async (req, res) => res.status(201).json({ message: await chat.send(req.params.workspaceId, req.user.id, req.body.body) }),
};
