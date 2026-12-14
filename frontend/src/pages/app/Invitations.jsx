import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MailOpen } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import useApi from '../../lib/useApi';
import { date, ROLE_LABEL } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { useWorkspaces } from '../../context/WorkspacesContext';
import { Avatar, Button, EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui';

function InvitationCard({ inv, onRespond, busy }) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:flex-row sm:items-center">
      <Avatar user={inv.invitedBy} size={40} />
      <div className="min-w-0 flex-1">
        <p className="font-medium"><b>{inv.invitedBy.name}</b> invited you to <b>{inv.workspace.name}</b></p>
        <p className="text-[13px] text-muted">Join as {ROLE_LABEL[inv.role].toLowerCase()} · expires {date(inv.expiresAt)}</p>
        {inv.workspace.description && <p className="mt-1 text-sm text-ink-2">{inv.workspace.description}</p>}
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={Boolean(busy)} loading={busy === 'reject'} onClick={() => onRespond('reject')}>Decline</Button>
        <Button disabled={Boolean(busy)} loading={busy === 'accept'} onClick={() => onRespond('accept')}>Accept invitation</Button>
      </div>
    </div>
  );
}

const useRespond = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const { reload } = useWorkspaces();
  return async (url, action, name) => {
    const { data } = await api.post(`${url}/${action}`);
    if (action === 'accept') { await reload({ silent: true }); toast.success(`You joined ${name}`); navigate(`/workspaces/${data.workspaceId}`); }
    else toast.info(`Declined the invitation to ${name}`);
  };
};

export default function Invitations() {
  const { data, setData, loading, error, reload } = useApi('/invitations');
  const [busy, setBusy] = useState({});
  const toast = useToast();
  const respond = useRespond();
  useSocketEvent('invitation:new', (inv) => setData((d) => d && { items: [inv, ...d.items] }), []);

  const handle = async (inv, action) => {
    setBusy({ [inv.id]: action });
    try { await respond(`/invitations/${inv.id}`, action, inv.workspace.name); setData((d) => ({ items: d.items.filter((x) => x.id !== inv.id) })); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy({}); }
  };

  return (
    <>
      <PageHeader title="Invitations" description="Workspaces you've been invited to join." />
      {loading ? <Skeleton className="h-28 rounded-xl" /> : error ? <ErrorState error={error} onRetry={reload} />
        : !data.items.length ? <EmptyState icon={MailOpen} title="No pending invitations">When a teammate invites your email address to a workspace, it shows up here and in your notifications.</EmptyState>
        : <div className="max-w-3xl space-y-3">{data.items.map((inv) => <InvitationCard key={inv.id} inv={inv} busy={busy[inv.id]} onRespond={(a) => handle(inv, a)} />)}</div>}
    </>
  );
}

export function InvitationLanding() {
  const { token } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const respond = useRespond();
  const { data, loading, error } = useApi(`/invitations/token/${token}`);
  const [busy, setBusy] = useState(null);
  const [done, setDone] = useState(false);

  const handle = async (action) => {
    setBusy(action);
    try { await respond(`/invitations/token/${token}`, action, data.invitation.workspace.name); setDone(true); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Workspace invitation" />
      {loading ? <Skeleton className="h-28 rounded-xl" />
        : error ? (
          <EmptyState icon={MailOpen} title="This invitation isn't available" action={<Link to="/invitations"><Button variant="secondary">View my invitations</Button></Link>}>
            It may have expired or been revoked, or it was sent to a different email address than {user.email}.
          </EmptyState>
        ) : data.invitation.status !== 'PENDING' || done ? <p className="text-muted">This invitation was already {data.invitation.status.toLowerCase()}.</p>
        : <InvitationCard inv={data.invitation} busy={busy} onRespond={handle} />}
    </div>
  );
}
