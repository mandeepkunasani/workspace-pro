const { z, id, singleLine, trimmed, email, optionalDate, params } = require('./common');

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a hex value like #6366f1');

module.exports = {
  wsParams: params({ workspaceId: id }),
  memberParams: params({ workspaceId: id, memberId: id }),
  inviteParams: params({ workspaceId: id, invitationId: id }),
  projectParams: params({ projectId: id }),
  taskParams: params({ taskId: id }),
  commentParams: params({ taskId: id, commentId: id }),
  attachmentParams: params({ attachmentId: id }),
  idParams: params({ id }),

  workspaceCreate: z.object({ name: singleLine(2, 60), description: trimmed(0, 500).optional().nullable() }),
  workspaceUpdate: z.object({ name: singleLine(2, 60).optional(), description: trimmed(0, 500).optional().nullable() }),
  invite: z.object({ email, role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']).default('MEMBER') }),
  memberRole: z.object({ role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']) }),

  projectCreate: z.object({ name: singleLine(2, 80), description: trimmed(0, 2000).optional().nullable(), color: hexColor.optional(), deadline: optionalDate }),
  projectUpdate: z.object({
    name: singleLine(2, 80).optional(), description: trimmed(0, 2000).optional().nullable(), color: hexColor.optional(),
    deadline: optionalDate, status: z.enum(['ACTIVE', 'COMPLETED', 'ARCHIVED']).optional(),
  }),
  projectListQuery: z.object({ status: z.enum(['ACTIVE', 'COMPLETED', 'ARCHIVED']).optional() }),

  taskCreate: z.object({
    title: singleLine(1, 200), description: trimmed(0, 10000).optional().nullable(),
    status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).optional(), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
    dueDate: optionalDate, assigneeId: id.optional().nullable(),
  }),
  taskUpdate: z.object({
    title: singleLine(1, 200).optional(), description: trimmed(0, 10000).optional().nullable(),
    status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).optional(), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
    dueDate: optionalDate, assigneeId: id.optional().nullable(),
  }).refine((o) => Object.keys(o).length > 0, 'Nothing to update'),
  taskMove: z.object({ status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']), index: z.number().int().min(0).max(100000) }),
  taskListQuery: z.object({ assigneeId: id.optional(), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(), search: z.string().max(100).optional() }),
  comment: z.object({ body: trimmed(1, 5000) }),
  chat: z.object({ body: trimmed(1, 4000) }),
  chatQuery: z.object({ before: z.iso.datetime().optional(), take: z.coerce.number().int().min(1).max(100).optional() }),
  activityQuery: z.object({ projectId: id.optional(), cursor: id.optional() }),
};
