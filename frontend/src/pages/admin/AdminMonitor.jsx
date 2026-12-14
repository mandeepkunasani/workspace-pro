import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { downloadFile, errorMessage } from '../../lib/api';
import { date, describeActivity, dateTime, timeAgo } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { Avatar, Button, Input, PageHeader, Panel } from '../../components/ui';
import { Table, Toolbar, useAdminList } from './AdminTable';

export function AdminWorkspaces() {
  const list = useAdminList('/admin/workspaces');
  return (
    <>
      <PageHeader title="Workspaces" description={list.data ? `${list.data.total} workspaces` : ' '} />
      <Toolbar list={list} placeholder="Search workspace name" />
      <Table list={list} columns={[
        { label: 'Workspace', render: (w) => <p className="font-medium">{w.name}</p> },
        { label: 'Owner', render: (w) => <div className="flex items-center gap-2"><Avatar user={w.owner} size={24} /><span className="truncate">{w.owner.email}</span></div> },
        { label: 'Members', render: (w) => w._count.members },
        { label: 'Projects', render: (w) => w._count.projects },
        { label: 'Events', render: (w) => w._count.activities },
        { label: 'Last activity', render: (w) => (w.lastActivityAt ? <span title={dateTime(w.lastActivityAt)}>{timeAgo(w.lastActivityAt)}</span> : '—') },
        { label: 'Created', render: (w) => date(w.createdAt) },
      ]} />
    </>
  );
}

export function AdminActivity() {
  const list = useAdminList('/admin/activity', { pageSize: 30 });
  return (
    <>
      <PageHeader title="Platform activity" description="Every recorded action across workspaces, plus admin actions." />
      <Toolbar list={list} filters={[['action', 'All actions', [['task', 'Tasks'], ['project', 'Projects'], ['member', 'Members'], ['invitation', 'Invitations'], ['comment', 'Comments'], ['admin', 'Admin actions']]]]} />
      <Table list={list} columns={[
        { label: 'When', render: (a) => <span title={dateTime(a.createdAt)}>{timeAgo(a.createdAt)}</span> },
        { label: 'Who', render: (a) => (a.actor ? <div className="flex items-center gap-2"><Avatar user={a.actor} size={24} />{a.actor.name}</div> : '—') },
        { label: 'What', render: (a) => describeActivity(a) },
        { label: 'Workspace', render: (a) => a.workspace?.name || <span className="text-muted">Platform</span> },
      ]} />
    </>
  );
}

const REPORTS = [
  ['users', 'Users', 'Every account with plan, verification and block status.'],
  ['transactions', 'Payment transactions', 'Payments with Razorpay IDs, amounts in ₹, status and invoice numbers.'],
  ['subscriptions', 'Subscriptions', 'Subscriptions with plan, cycle, status and billing period.'],
  ['workspaces', 'Workspaces', 'Workspaces with owners, member and project counts.'],
];

export function AdminReports() {
  const toast = useToast();
  const [range, setRange] = useState({ from: '', to: '' });
  const [busy, setBusy] = useState(null);
  const download = async (type) => {
    setBusy(type);
    const qs = new URLSearchParams({ type, ...(range.from ? { from: range.from } : {}), ...(range.to ? { to: range.to } : {}) });
    try { await downloadFile(`/admin/reports?${qs}`, `workspace-pro-${type}.csv`); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };
  return (
    <>
      <PageHeader title="Reports" description="Download CSV exports. Leave the dates empty to include everything." />
      <div className="mb-6 flex max-w-md gap-4"><Input label="From" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /><Input label="To" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div>
      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.map(([type, title, desc]) => (
          <Panel key={type}>
            <h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-muted">{desc}</p>
            <Button className="mt-4" variant="secondary" icon={FileDown} loading={busy === type} onClick={() => download(type)}>Download CSV</Button>
          </Panel>
        ))}
      </div>
    </>
  );
}
