export const rupees = (paise, { compact = false } = {}) => {
  let v = (paise || 0) / 100;
  if (compact) v = Math.round(v);
  if (compact && v >= 100000) return `₹${Number((v / 100000).toFixed(v >= 1000000 ? 1 : 2))}L`;
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
};
export const date = (d, opts = {}) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...opts }) : '—');
export const dateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
export const timeAgo = (d) => {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24); if (days < 7) return `${days}d ago`;
  return date(d, { year: undefined });
};
export const bytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
export const isOverdue = (task) => task.dueDate && task.status !== 'COMPLETED' && new Date(task.dueDate) < new Date(new Date().toDateString());
export const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export const STATUS = {
  TODO: { label: 'To do', color: 'var(--slate-todo)' },
  IN_PROGRESS: { label: 'In progress', color: 'var(--marigold)' },
  COMPLETED: { label: 'Completed', color: 'var(--lagoon)' },
};
export const PRIORITY = {
  LOW: { label: 'Low', cls: 'text-muted bg-surface-2' },
  MEDIUM: { label: 'Medium', cls: 'text-ink-2 bg-surface-2' },
  HIGH: { label: 'High', cls: 'text-marigold-ink bg-marigold-soft' },
  URGENT: { label: 'Urgent', cls: 'text-danger bg-danger-soft' },
};
export const ROLE_LABEL = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Member', VIEWER: 'Viewer' };
export const ROLE_RANK = { VIEWER: 0, MEMBER: 1, ADMIN: 2, OWNER: 3 };
export const can = (role, min) => ROLE_RANK[role] >= ROLE_RANK[min];

const ACTIONS = {
  'workspace.created': (m) => `created the workspace`,
  'workspace.updated': () => 'updated workspace settings',
  'project.created': (m) => `created project ${m.name}`,
  'project.updated': (m) => `updated project ${m.name}`,
  'project.completed': (m) => `marked project ${m.name} complete`,
  'project.archived': (m) => `archived project ${m.name}`,
  'project.active': (m) => `reopened project ${m.name}`,
  'project.deleted': (m) => `deleted project ${m.name}`,
  'task.created': (m) => `added “${m.title}”`,
  'task.updated': (m) => `edited “${m.title}”`,
  'task.completed': (m) => `completed “${m.title}”`,
  'task.status_changed': (m) => `moved “${m.title}” to ${STATUS[m.to]?.label.toLowerCase() || m.to}`,
  'task.assigned': (m) => `assigned “${m.title}”${m.assignee ? ` to ${m.assignee}` : ''}`,
  'task.deleted': (m) => `deleted “${m.title}”`,
  'comment.created': (m) => `commented on “${m.title}”`,
  'attachment.added': (m) => `attached ${m.file} to “${m.title}”`,
  'invitation.sent': (m) => `invited ${m.email} as ${m.role?.toLowerCase()}`,
  'invitation.accepted': () => 'joined the workspace',
  'invitation.rejected': () => 'declined an invitation',
  'member.role_changed': (m) => `changed ${m.name}’s role to ${m.to?.toLowerCase()}`,
  'member.removed': (m) => `removed ${m.name}`,
  'member.left': () => 'left the workspace',
};
export const describeActivity = (a) => (ACTIONS[a.action] ? ACTIONS[a.action](a.metadata || {}) : a.action.replace(/[._]/g, ' '));
