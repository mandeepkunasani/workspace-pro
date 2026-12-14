import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailPlus, Trash2, LogOut } from 'lucide-react';
import api, { errorCode, errorMessage } from '../../../lib/api';
import useApi from '../../../lib/useApi';
import { can, date, ROLE_LABEL } from '../../../lib/format';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useWorkspaces } from '../../../context/WorkspacesContext';
import { useNavigate } from 'react-router-dom';
import { Avatar, Badge, Button, ConfirmDialog, IconButton, Input, Modal, Panel, Select, Skeleton } from '../../../components/ui';

function InviteModal({ open, onClose, workspace, role, onSent }) {
  const [form, setForm] = useState({ email: '', role: 'MEMBER' });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const submit = async (e) => {
    e.preventDefault(); setSaving(true); setError(null);
    try {
      await api.post(`/workspaces/${workspace.id}/invitations`, form);
      toast.success(`Invitation sent to ${form.email}`);
      setForm({ email: '', role: 'MEMBER' }); onSent(); onClose();
    } catch (err) { setError({ message: errorMessage(err), limit: errorCode(err) === 'PLAN_LIMIT' }); } finally { setSaving(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Invite to ${workspace.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Email address" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="teammate@company.com" />
        <Select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
          hint={{ ADMIN: 'Can manage members, projects and settings.', MEMBER: 'Can create and edit projects, tasks and comments.', VIEWER: 'Can view everything and chat, but not edit.' }[form.role]}>
          {role === 'OWNER' && <option value="ADMIN">Admin</option>}
          <option value="MEMBER">Member</option><option value="VIEWER">Viewer</option>
        </Select>
        {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error.message} {error.limit && <Link to="/billing" className="font-semibold underline">See plans</Link>}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving}>Send invitation</Button></div>
      </form>
    </Modal>
  );
}

export default function MembersTab({ workspace, role, reload }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { reload: reloadWorkspaces } = useWorkspaces();
  const [inviting, setInviting] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const isAdmin = can(role, 'ADMIN');
  const invites = useApi(isAdmin ? `/workspaces/${workspace.id}/invitations` : null);

  const canManage = (m) => isAdmin && m.userId !== user.id && m.role !== 'OWNER' && (role === 'OWNER' || m.role !== 'ADMIN');
  const changeRole = async (m, newRole) => {
    try { await api.patch(`/workspaces/${workspace.id}/members/${m.id}`, { role: newRole }); toast.success(`${m.user.name} is now ${ROLE_LABEL[newRole].toLowerCase()}`); reload({ silent: true }); }
    catch (e) { toast.error(errorMessage(e)); }
  };
  const run = async () => {
    setBusy(true);
    try {
      if (confirm.type === 'remove') { await api.delete(`/workspaces/${workspace.id}/members/${confirm.member.id}`); toast.success(`Removed ${confirm.member.user.name}`); reload({ silent: true }); }
      if (confirm.type === 'revoke') { await api.delete(`/workspaces/${workspace.id}/invitations/${confirm.invite.id}`); toast.success('Invitation revoked'); invites.reload({ silent: true }); }
      if (confirm.type === 'leave') { await api.post(`/workspaces/${workspace.id}/leave`); toast.success(`You left ${workspace.name}`); await reloadWorkspaces({ silent: true }); navigate('/dashboard'); }
      setConfirm(null);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  const seats = workspace.ownerPlan.maxMembers;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel padded={false} title={`Members (${workspace.members.length}${seats ? ` of ${seats} seats` : ''})`}
        action={isAdmin ? <Button size="sm" icon={MailPlus} onClick={() => setInviting(true)}>Invite</Button> : role !== 'OWNER' && <Button size="sm" variant="ghost" icon={LogOut} onClick={() => setConfirm({ type: 'leave' })}>Leave workspace</Button>}>
        <ul className="divide-y divide-line">
          {workspace.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-3">
              <Avatar user={m.user} size={36} />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{m.user.name}{m.userId === user.id && <span className="text-muted"> (you)</span>}</p><p className="truncate text-[12px] text-muted">{m.user.email} · joined {date(m.joinedAt)}</p></div>
              {canManage(m) ? (
                <>
                  <select aria-label={`Role for ${m.user.name}`} value={m.role} onChange={(e) => changeRole(m, e.target.value)} className="h-8 rounded-md border border-line-strong bg-surface px-2 text-[13px]">
                    {role === 'OWNER' && <option value="ADMIN">Admin</option>}<option value="MEMBER">Member</option><option value="VIEWER">Viewer</option>
                  </select>
                  <IconButton label={`Remove ${m.user.name}`} icon={Trash2} onClick={() => setConfirm({ type: 'remove', member: m })} />
                </>
              ) : <Badge tone={m.role === 'OWNER' ? 'marigold' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>}
            </li>
          ))}
        </ul>
      </Panel>

      {isAdmin && (
        <Panel title="Pending invitations" padded={false}>
          {invites.loading ? <div className="p-5"><Skeleton className="h-10" /></div>
            : !invites.data?.items.length ? <p className="px-5 py-8 text-center text-sm text-muted">No pending invitations. Invite teammates by email; they can accept from their dashboard or the email link.</p>
            : <ul className="divide-y divide-line">{invites.data.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{i.email}</p><p className="text-[12px] text-muted">{ROLE_LABEL[i.role]} · by {i.invitedBy.name} · expires {date(i.expiresAt)}</p></div>
                <Button size="sm" variant="ghost" onClick={() => setConfirm({ type: 'revoke', invite: i })}>Revoke</Button>
              </li>))}</ul>}
        </Panel>
      )}

      <InviteModal open={inviting} onClose={() => setInviting(false)} workspace={workspace} role={role} onSent={() => invites.reload({ silent: true })} />
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} loading={busy} onConfirm={run}
        title={confirm?.type === 'remove' ? 'Remove member' : confirm?.type === 'revoke' ? 'Revoke invitation' : 'Leave workspace'}
        confirmLabel={confirm?.type === 'remove' ? 'Remove member' : confirm?.type === 'revoke' ? 'Revoke invitation' : 'Leave workspace'}>
        {confirm?.type === 'remove' && <>Remove <b>{confirm.member.user.name}</b> from {workspace.name}? Their open tasks will be unassigned.</>}
        {confirm?.type === 'revoke' && <>The link sent to <b>{confirm.invite.email}</b> will stop working.</>}
        {confirm?.type === 'leave' && <>You'll lose access to {workspace.name} until someone invites you again.</>}
      </ConfirmDialog>
    </div>
  );
}
