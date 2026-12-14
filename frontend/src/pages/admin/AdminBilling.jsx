import { date, rupees } from '../../lib/format';
import { Avatar, Badge, PageHeader } from '../../components/ui';
import { Table, Toolbar, useAdminList } from './AdminTable';

const SUB_TONE = { ACTIVE: 'lagoon', PENDING: 'marigold', HALTED: 'danger', CANCELLED: 'neutral', COMPLETED: 'neutral' };
const PAY_TONE = { CAPTURED: 'lagoon', AUTHORIZED: 'lagoon', FAILED: 'danger', REFUNDED: 'neutral', CREATED: 'outline' };
const who = (u) => <div className="flex items-center gap-2.5"><Avatar user={u} size={26} /><div className="min-w-0"><p className="truncate font-medium">{u.name}</p><p className="truncate text-[12px] text-muted">{u.email}</p></div></div>;

export function AdminSubscriptions() {
  const list = useAdminList('/admin/subscriptions');
  return (
    <>
      <PageHeader title="Subscriptions" description={list.data ? `${list.data.total} subscriptions` : ' '} />
      <Toolbar list={list} placeholder="Search customer" filters={[
        ['status', 'Any status', ['ACTIVE', 'PENDING', 'HALTED', 'CANCELLED', 'COMPLETED'].map((s) => [s, s[0] + s.slice(1).toLowerCase()])],
        ['plan', 'Any plan', [['PRO', 'Pro'], ['ENTERPRISE', 'Enterprise']]],
      ]} />
      <Table list={list} columns={[
        { label: 'Customer', render: (s) => who(s.user) },
        { label: 'Plan', render: (s) => `${s.plan.name}, ${s.billingCycle.toLowerCase()}` },
        { label: 'Price', render: (s) => rupees(s.billingCycle === 'YEARLY' ? s.plan.priceYearly : s.plan.priceMonthly) },
        { label: 'Status', render: (s) => <><Badge tone={SUB_TONE[s.status]}>{s.status.toLowerCase()}</Badge>{s.cancelAtPeriodEnd && <p className="mt-1 text-[12px] text-muted">cancels at period end</p>}</> },
        { label: 'Current period', render: (s) => (s.currentPeriodEnd ? `${date(s.currentPeriodStart)} – ${date(s.currentPeriodEnd)}` : '—') },
        { label: 'Razorpay ID', render: (s) => <span className="text-[12px] text-muted">{s.razorpaySubscriptionId || 'manual'}</span> },
      ]} />
    </>
  );
}

export function AdminTransactions() {
  const list = useAdminList('/admin/transactions');
  return (
    <>
      <PageHeader title="Payment transactions" description={list.data ? `${list.data.total} transactions · ${rupees(list.data.capturedTotal)} captured in this view` : ' '} />
      <Toolbar list={list} placeholder="Search email or payment ID" filters={[['status', 'Any status', ['CAPTURED', 'AUTHORIZED', 'FAILED', 'REFUNDED'].map((s) => [s, s[0] + s.slice(1).toLowerCase()])]]} />
      <Table list={list} columns={[
        { label: 'Date', render: (t) => date(t.createdAt) },
        { label: 'Customer', render: (t) => who(t.user) },
        { label: 'Amount', right: true, render: (t) => <span className="tabular-nums">{rupees(t.amount)}</span> },
        { label: 'Status', render: (t) => <><Badge tone={PAY_TONE[t.status]}>{t.status.toLowerCase()}</Badge>{t.failureReason && <p className="mt-1 max-w-48 text-[12px] text-danger">{t.failureReason}</p>}</> },
        { label: 'Method', render: (t) => t.method || '—' },
        { label: 'Payment ID', render: (t) => <span className="text-[12px] text-muted">{t.razorpayPaymentId}</span> },
        { label: 'Invoice', render: (t) => t.invoice?.number || '—' },
      ]} />
    </>
  );
}
