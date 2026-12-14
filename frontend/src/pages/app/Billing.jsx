import { useState } from 'react';
import { AlertTriangle, Download, Receipt } from 'lucide-react';
import api, { downloadFile, errorMessage } from '../../lib/api';
import useApi from '../../lib/useApi';
import { bytes, date, rupees } from '../../lib/format';
import { openSubscriptionCheckout } from '../../lib/razorpay';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import PlanGrid, { CycleToggle } from '../../components/PlanGrid';
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, PageHeader, Panel, Skeleton } from '../../components/ui';

const STATUS_TONE = { ACTIVE: 'lagoon', PENDING: 'marigold', HALTED: 'danger', CANCELLED: 'neutral' };
const PAY_TONE = { CAPTURED: 'lagoon', AUTHORIZED: 'lagoon', FAILED: 'danger', REFUNDED: 'neutral', CREATED: 'outline' };

function Meter({ label, used, limit, format = (v) => v }) {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm"><span className="text-ink-2">{label}</span><span className="tabular-nums text-muted">{format(used)} of {limit === null ? 'unlimited' : format(limit)}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full" style={{ width: `${limit === null ? 4 : pct}%`, background: pct > 85 ? 'var(--danger)' : 'var(--lagoon)' }} /></div>
    </div>
  );
}

export default function Billing() {
  const { reload: reloadUser } = useAuth();
  const toast = useToast();
  const overview = useApi('/billing/overview');
  const payments = useApi('/billing/payments');
  const [cycle, setCycle] = useState('MONTHLY');
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const refreshAll = () => { overview.reload({ silent: true }); payments.reload({ silent: true }); reloadUser().catch(() => {}); };

  const pay = async (checkout) => {
    const response = await openSubscriptionCheckout(checkout);
    setBusy('verify');
    await api.post('/billing/verify', response); // server verifies signature + re-fetches payment from Razorpay
    toast.success(`Payment verified. You're on ${checkout.planName}.`);
    refreshAll();
  };

  const choose = async (plan) => {
    setBusy(plan.code);
    try {
      const sub = overview.data.subscription;
      if (sub && sub.status !== 'CANCELLED' && !sub.cancelAtPeriodEnd) {
        const { data } = await api.post('/billing/change-plan', { planCode: plan.code, billingCycle: cycle });
        if (data.action === 'CHECKOUT') await pay(data.checkout);
        else if (data.action === 'SCHEDULED') { toast.success(`Switching to ${plan.name} on ${date(data.effectiveAt)}`); refreshAll(); }
        else { toast.success('Your plan will end at the close of this billing period'); refreshAll(); }
      } else {
        const { data } = await api.post('/billing/checkout', { planCode: plan.code, billingCycle: cycle });
        await pay(data);
      }
    } catch (e) {
      if (!e.dismissed) toast.error(errorMessage(e));
    } finally { setBusy(null); }
  };

  const runConfirm = async () => {
    setBusy('confirm');
    try {
      if (confirm === 'cancel-end' || confirm === 'cancel-now') { await api.post('/billing/cancel', { immediately: confirm === 'cancel-now' }); toast.success(confirm === 'cancel-now' ? 'Subscription cancelled' : 'Subscription will end at period close'); }
      if (confirm === 'undo-change') { await api.post('/billing/cancel-scheduled-change'); toast.success('Scheduled change removed'); }
      setConfirm(null); refreshAll();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  if (overview.loading) return <><PageHeader title="Billing" /><Skeleton className="h-40 rounded-xl" /><Skeleton className="mt-6 h-96 rounded-xl" /></>;
  if (overview.error) return <ErrorState error={overview.error} onRetry={overview.reload} />;
  const { plan, usage, subscription: sub, plans, paymentsEnabled } = overview.data;

  const action = (p) => {
    const isCurrent = p.code === plan.code && (!sub || sub.billingCycle === cycle || p.code === 'FREE');
    if (isCurrent) return { label: 'Current plan', disabled: true, variant: 'secondary' };
    if (p.code === 'FREE') return sub && !sub.cancelAtPeriodEnd && sub.status !== 'CANCELLED' ? { label: 'Downgrade to Free', variant: 'secondary', onClick: () => setConfirm('cancel-end') } : null;
    if (!paymentsEnabled) return { label: 'Payments not configured', disabled: true };
    const rank = { FREE: 0, PRO: 1, ENTERPRISE: 2 };
    const label = !sub || sub.status === 'CANCELLED' || sub.cancelAtPeriodEnd ? `Subscribe to ${p.name}` : rank[p.code] > rank[plan.code] || (p.code === plan.code && cycle === 'YEARLY') ? `Upgrade to ${p.name}` : `Switch to ${p.name}`;
    return { label, onClick: () => choose(p), loading: busy === p.code || (busy === 'verify' && false), disabled: Boolean(busy) };
  };

  return (
    <>
      <PageHeader title="Billing" description="Your plan, usage, payments and invoices. Payments are processed by Razorpay." />
      {busy === 'verify' && <p className="mb-4 rounded-md bg-surface-2 px-4 py-3 text-sm">Verifying your payment with Razorpay…</p>}
      {sub?.status === 'PENDING' && (
        <div className="mb-6 flex gap-3 rounded-xl border border-marigold bg-marigold-soft p-4 text-sm text-marigold-ink" role="alert">
          <AlertTriangle size={18} className="shrink-0" />
          <p><b>Your last renewal payment failed.</b> Razorpay is retrying automatically and you keep access in the meantime. Make sure the card or UPI mandate on your subscription is valid.</p>
        </div>
      )}
      {!paymentsEnabled && <p className="mb-6 rounded-md border border-line bg-surface px-4 py-3 text-sm text-muted">Payments are turned off on this server. Add Razorpay test keys to the backend environment to enable checkout.</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Current plan">
          <div className="flex flex-wrap items-baseline gap-3">
            <p className="font-display text-3xl font-semibold">{plan.name}</p>
            {sub && <Badge tone={STATUS_TONE[sub.status] || 'neutral'}>{sub.status === 'PENDING' ? 'Payment retrying' : sub.cancelAtPeriodEnd ? 'Cancels at period end' : sub.status.toLowerCase()}</Badge>}
          </div>
          {sub ? (
            <div className="mt-3 space-y-1 text-sm text-muted">
              <p>{rupees(sub.billingCycle === 'YEARLY' ? sub.plan.priceYearly : sub.plan.priceMonthly)} billed {sub.billingCycle === 'YEARLY' ? 'yearly' : 'monthly'}{sub.razorpaySubscriptionId ? '' : ' (granted by an administrator)'}</p>
              {sub.currentPeriodEnd && <p>{sub.cancelAtPeriodEnd ? 'Access ends' : 'Renews'} on {date(sub.currentPeriodEnd)}</p>}
              {sub.pendingPlan && <p className="text-marigold-ink">Switching to {sub.pendingPlan.name} on {date(sub.currentPeriodEnd)}. <button className="underline" onClick={() => setConfirm('undo-change')}>Keep {plan.name}</button></p>}
            </div>
          ) : <p className="mt-3 text-sm text-muted">Free forever. Upgrade when your team needs more room.</p>}
          {sub && sub.status !== 'CANCELLED' && (
            <div className="mt-5 flex flex-wrap gap-2">
              {!sub.cancelAtPeriodEnd && <Button size="sm" variant="secondary" onClick={() => setConfirm('cancel-end')}>Cancel at period end</Button>}
              <Button size="sm" variant="ghost" onClick={() => setConfirm('cancel-now')}>Cancel immediately</Button>
            </div>
          )}
        </Panel>
        <Panel title="Usage">
          <div className="space-y-5">
            <Meter label="Workspaces you own" used={usage.workspaces.used} limit={usage.workspaces.limit} />
            <Meter label="Projects in your largest workspace" used={usage.maxProjectsInWorkspace} limit={plan.maxProjects} />
            <Meter label="Members in your largest workspace" used={usage.maxMembersInWorkspace} limit={plan.maxMembers} />
            <Meter label="File storage" used={usage.storage.usedBytes} limit={usage.storage.limitBytes} format={bytes} />
          </div>
        </Panel>
      </div>

      <section className="mt-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Plans</h2><CycleToggle cycle={cycle} onChange={setCycle} /></div>
        <PlanGrid plans={plans} cycle={cycle} currentCode={plan.code} action={action} />
        <p className="mt-3 text-[13px] text-muted">Upgrades start immediately with a new Razorpay subscription and your previous plan is cancelled. Downgrades take effect at the end of the current period. Prices include applicable taxes.</p>
      </section>

      <Panel title="Payment history" padded={false} className="mt-10">
        {payments.loading ? <div className="p-5"><Skeleton className="h-24" /></div>
          : payments.error ? <div className="p-5"><ErrorState error={payments.error} onRetry={payments.reload} /></div>
          : !payments.data.items.length ? <div className="p-5"><EmptyState icon={Receipt} title="No payments yet">Payments and invoices appear here after your first subscription charge.</EmptyState></div>
          : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead><tr className="border-b border-line text-left text-[13px] text-muted"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-5 py-2.5 font-medium">Plan</th><th className="px-5 py-2.5 font-medium">Amount</th><th className="px-5 py-2.5 font-medium">Status</th><th className="px-5 py-2.5 font-medium">Payment ID</th><th className="px-5 py-2.5 font-medium"><span className="sr-only">Invoice</span></th></tr></thead>
                <tbody className="divide-y divide-line">
                  {payments.data.items.map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-3">{date(p.createdAt)}</td>
                      <td className="px-5 py-3">{p.subscription?.plan?.name || '—'}</td>
                      <td className="px-5 py-3 tabular-nums">{rupees(p.amount)}</td>
                      <td className="px-5 py-3"><Badge tone={PAY_TONE[p.status]}>{p.status.toLowerCase()}</Badge>{p.failureReason && <p className="mt-1 text-[12px] text-danger">{p.failureReason}</p>}</td>
                      <td className="px-5 py-3 text-[13px] text-muted">{p.razorpayPaymentId}</td>
                      <td className="px-5 py-3 text-right">{p.invoice && <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadFile(`/billing/invoices/${p.invoice.id}/pdf`, `${p.invoice.number}.pdf`).catch((e) => toast.error(errorMessage(e)))}>{p.invoice.number}</Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Panel>

      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} loading={busy === 'confirm'} onConfirm={runConfirm}
        tone={confirm === 'undo-change' ? 'primary' : 'danger'}
        title={confirm === 'undo-change' ? 'Keep current plan' : confirm === 'cancel-now' ? 'Cancel immediately' : 'Cancel at period end'}
        confirmLabel={confirm === 'undo-change' ? 'Keep my plan' : 'Cancel subscription'}>
        {confirm === 'cancel-end' && <>You keep {plan.name} until {date(sub?.currentPeriodEnd)}, then move to Free. No further charges.</>}
        {confirm === 'cancel-now' && <>You'll move to Free right away and lose {plan.name} features. The current period isn't refunded.</>}
        {confirm === 'undo-change' && <>Cancel the scheduled switch to {sub?.pendingPlan?.name} and stay on {plan.name}.</>}
      </ConfirmDialog>
    </>
  );
}
