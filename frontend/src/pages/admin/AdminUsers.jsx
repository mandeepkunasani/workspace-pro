import { useState } from 'react';
import { X } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import useApi from '../../lib/useApi';
import { date, dateTime, rupees, ROLE_LABEL } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Avatar, Badge, Button, ConfirmDialog, Drawer, IconButton, PageHeader, Skeleton } from '../../components/ui';
import { Table, Toolbar, useAdminList } from './AdminTable';

function UserDrawer({ id, onClose, onChanged }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const { data, loading, reload } = useApi(`/admin/users/${id}`);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const u = data?.user;
  const toggleBlock = async () => {
    setBusy(true);
    try { await api.post(`/admin/users/${id}/${u.isBlocked ? 'unblock' : 'block'}`); toast.success(u.isBlocked ? `${u.name} unblocked` : `${u.name} blocked and signed out`); setConfirm(false); reload({ silent: true }); onChanged(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Drawer open onClose={onClose} title="User details">
      <div className="flex items-center justify-between border-b border-line px-5 py-3"><h2 className="font-semibold">User details</h2><IconButton label="Close" icon={X} onClick={onClose} /></div>
      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        {loading ? <Skeleton className="h-40" /> : u && <>
          <div className="flex items-center gap-4">
            <Avatar user={u} size={52} />
            <div className="min-w-0 flex-1"><p className="text-lg font-semibold">{u.name}</p><p className="text-sm text-muted">{u.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">{u.isBlocked ? <Badge tone="danger">Blocked</Badge> : <Badge tone="lagoon">Active</Badge>}{u.role === 'ADMIN' && <Badge tone="marigold">Admin</Badge>}{!u.emailVerified && <Badge tone="outline">Unverified</Badge>}{u.googleLinked && <Badge>Google</Badge>}</div></div>
          </div>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-muted">Joined</dt><dd>{date(u.createdAt)}</dd></div><div><dt className="text-muted">Last sign-in</dt><dd>{dateTime(u.lastLoginAt)}</dd></div>
            <div><dt className="text-muted">Assigned tasks</dt><dd>{u.counts.assignedTasks}</dd></div><div><dt className="text-muted">Comments</dt><dd>{u.counts.comments}</dd></div>
          </dl>
          <section><h3 className="mb-2 text-sm font-semibold">Workspaces</h3>{u.memberships.length ? <ul className="space-y-1 text-sm">{u.memberships.map((m) => <li key={m.id} className="flex justify-between"><span>{m.workspace.name}</span><span className="text-muted">{ROLE_LABEL[m.role]}</span></li>)}</ul> : <p className="text-sm text-muted">None</p>}</section>
          <section><h3 className="mb-2 text-sm font-semibold">Subscriptions</h3>{u.subscriptions.length ? <ul className="space-y-1 text-sm">{u.subscriptions.map((s) => <li key={s.id} className="flex justify-between"><span>{s.plan.name} · {s.billingCycle.toLowerCase()}</span><span className="text-muted">{s.status.toLowerCase()}</span></li>)}</ul> : <p className="text-sm text-muted">Free plan</p>}</section>
          <section><h3 className="mb-2 text-sm font-semibold">Recent payments</h3>{u.transactions.length ? <ul className="space-y-1 text-sm">{u.transactions.map((t) => <li key={t.id} className="flex justify-between"><span>{date(t.createdAt)} · {rupees(t.amount)}</span><span className={t.status === 'FAILED' ? 'text-danger' : 'text-muted'}>{t.status.toLowerCase()}</span></li>)}</ul> : <p className="text-sm text-muted">No payments</p>}</section>
          {u.id !== me.id && u.role !== 'ADMIN' && <Button variant={u.isBlocked ? 'secondary' : 'danger'} onClick={() => setConfirm(true)}>{u.isBlocked ? 'Unblock account' : 'Block account'}</Button>}
        </>}
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} loading={busy} onConfirm={toggleBlock} tone={u?.isBlocked ? 'primary' : 'danger'}
        title={u?.isBlocked ? 'Unblock account' : 'Block account'} confirmLabel={u?.isBlocked ? 'Unblock account' : 'Block account'}>
        {u?.isBlocked ? `${u.name} will be able to sign in again.` : `${u?.name} will be signed out everywhere and can't sign in until unblocked. Their data is kept.`}
      </ConfirmDialog>
    </Drawer>
  );
}

export default function AdminUsers() {
  const list = useAdminList('/admin/users');
  const [selected, setSelected] = useState(null);
  return (
    <>
      <PageHeader title="Users" description={list.data ? `${list.data.total} accounts` : ' '} />
      <Toolbar list={list} placeholder="Search name or email" filters={[
        ['status', 'Any status', [['active', 'Active'], ['blocked', 'Blocked']]], ['plan', 'Any plan', [['FREE', 'Free'], ['PRO', 'Pro'], ['ENTERPRISE', 'Enterprise']]],
        ['role', 'Any role', [['USER', 'User'], ['ADMIN', 'Admin']]], ['verified', 'Verified or not', [['true', 'Verified'], ['false', 'Unverified']]],
      ]} />
      <Table list={list} onRowClick={(u) => setSelected(u.id)} columns={[
        { label: 'User', render: (u) => <div className="flex items-center gap-3"><Avatar user={u} size={30} /><div className="min-w-0"><p className="truncate font-medium">{u.name}</p><p className="truncate text-[12px] text-muted">{u.email}</p></div></div> },
        { label: 'Plan', render: (u) => <Badge tone={u.plan === 'FREE' ? 'neutral' : 'marigold'}>{u.plan[0] + u.plan.slice(1).toLowerCase()}</Badge> },
        { label: 'Status', render: (u) => (u.isBlocked ? <Badge tone="danger">Blocked</Badge> : u.emailVerified ? <Badge tone="lagoon">Active</Badge> : <Badge tone="outline">Unverified</Badge>) },
        { label: 'Workspaces', render: (u) => `${u.counts.ownedWorkspaces} owned, ${u.counts.memberships} total` },
        { label: 'Joined', render: (u) => date(u.createdAt) },
        { label: 'Last sign-in', render: (u) => dateTime(u.lastLoginAt) },
      ]} />
      {selected && <UserDrawer id={selected} onClose={() => setSelected(null)} onChanged={() => list.reload({ silent: true })} />}
    </>
  );
}
