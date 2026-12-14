const router = require('express').Router();
const c = require('../controllers/workspace.controller');
const v = require('../validators/workspace.validators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { workspaceRole } = require('../middleware/workspaceAccess');

router.use(requireAuth);
router.get('/', c.list);
router.post('/', validate({ body: v.workspaceCreate }), c.create);

const ws = (role) => [validate({ params: v.wsParams }), workspaceRole(role)];
router.get('/:workspaceId', ...ws('VIEWER'), c.get);
router.patch('/:workspaceId', ...ws('ADMIN'), validate({ body: v.workspaceUpdate }), c.update);
router.delete('/:workspaceId', ...ws('OWNER'), c.remove);

router.get('/:workspaceId/members', ...ws('VIEWER'), c.members);
router.patch('/:workspaceId/members/:memberId', validate({ params: v.memberParams, body: v.memberRole }), workspaceRole('ADMIN'), c.updateMember);
router.delete('/:workspaceId/members/:memberId', validate({ params: v.memberParams }), workspaceRole('ADMIN'), c.removeMember);
router.post('/:workspaceId/leave', ...ws('VIEWER'), c.leave);

router.get('/:workspaceId/invitations', ...ws('ADMIN'), c.invitations);
router.post('/:workspaceId/invitations', ...ws('ADMIN'), validate({ body: v.invite }), c.invite);
router.delete('/:workspaceId/invitations/:invitationId', validate({ params: v.inviteParams }), workspaceRole('ADMIN'), c.revokeInvitation);

router.get('/:workspaceId/projects', ...ws('VIEWER'), validate({ query: v.projectListQuery }), c.projects);
router.post('/:workspaceId/projects', ...ws('MEMBER'), validate({ body: v.projectCreate }), c.createProject);

router.get('/:workspaceId/activity', ...ws('VIEWER'), validate({ query: v.activityQuery }), c.activity);
router.get('/:workspaceId/analytics', ...ws('VIEWER'), c.analytics);
router.get('/:workspaceId/chat', ...ws('VIEWER'), validate({ query: v.chatQuery }), c.chatHistory);
router.post('/:workspaceId/chat', ...ws('VIEWER'), validate({ body: v.chat }), c.chatSend);

module.exports = router;
