import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import useApi from '../../lib/useApi';
import { rupees } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, ErrorState, Input, Modal, PageHeader, Skeleton, Textarea } from '../../components/ui';

const limitText = (v) => (v === null ? 'Unlimited' : v);

function PlanEditor({ plan, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: plan.name, description: plan.description || '', priceMonthly: plan.priceMonthly / 100, priceYearly: plan.priceYearly / 100,
    maxWorkspaces: plan.maxWorkspaces ?? '', maxProjects: plan.maxProjects ?? '', maxMembers: plan.maxMembers ?? '', storageMb: plan.storageMb,
    advancedAnalytics: plan.advancedAnalytics, prioritySupport: plan.prioritySupport, isActive: plan.isActive, features: (plan.features || []).join('\n'),
  });
  const [saving, setSaving] = useState(false);
  const num = (v) => (v === '' ? null : Number(v));
  const save = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const { data } = await api.patch(`/admin/plans/${plan.id}`, {
        name: f.name, description: f.description || null, priceMonthly: Math.round(Number(f.priceMonthly) * 100), priceYearly: Math.round(Number(f.priceYearly) * 100),
        maxWorkspaces: num(f.maxWorkspaces), maxProjects: num(f.maxProjects), maxMembers: num(f.maxMembers), storageMb: Number(f.storageMb),
        advancedAnalytics: f.advancedAnalytics, prioritySupport: f.prioritySupport, isActive: f.isActive, features: f.features.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      toast.success(`${data.plan.name} plan saved`); onSaved(); onClose();
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const free = plan.code === 'FREE';
  return (
    <Modal open onClose={onClose} title={`Edit ${plan.name} plan`} width="max-w-2xl">
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" value={f.name} onChange={set('name')} required />
          <Input label="Storage (MB)" type="number" min={10} value={f.storageMb} onChange={set('storageMb')} required />
          <Input label="Monthly price (₹)" type="number" min={0} step="0.01" value={f.priceMonthly} onChange={set('priceMonthly')} disabled={free} />
          <Input label="Yearly price (₹)" type="number" min={0} step="0.01" value={f.priceYearly} onChange={set('priceYearly')} disabled={free} />
          <Input label="Max workspaces" type="number" min={1} placeholder="Unlimited" value={f.maxWorkspaces} onChange={set('maxWorkspaces')} />
          <Input label="Max projects per workspace" type="number" min={1} placeholder="Unlimited" value={f.maxProjects} onChange={set('maxProjects')} />
          <Input label="Max members per workspace" type="number" min={1} placeholder="Unlimited" value={f.maxMembers} onChange={set('maxMembers')} />
        </div>
        <Textarea label="Description" rows={2} value={f.description} onChange={set('description')} />
        <Textarea label="Features (one per line)" rows={5} value={f.features} onChange={set('features')} />
        <div className="flex flex-wrap gap-5 text-sm">
          {[['advancedAnalytics', 'Advanced analytics'], ['prioritySupport', 'Priority support'], ['isActive', 'Available for purchase']].map(([k, l]) => (
            <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={f[k]} onChange={set(k)} disabled={free && k === 'isActive'} className="size-4 accent-[var(--lagoon)]" />{l}</label>
          ))}
        </div>
        {!free && <p className="rounded-md bg-surface-2 px-3 py-2 text-[13px] text-muted">Changing a price creates a new Razorpay plan the next time you sync. Existing subscribers keep their current price.</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving}>Save plan</Button></div>
      </form>
    </Modal>
  );
}

export default function AdminPlans() {
  const { data, loading, error, reload } = useApi('/admin/plans');
  const [editing, setEditing] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const toast = useToast();
  const sync = async () => {
    setSyncing(true);
    try { const { data: r } = await api.post('/admin/plans/sync'); toast.success(r.created.length ? `Created ${r.created.length} Razorpay plan(s)` : 'All plans are already synced'); reload({ silent: true }); }
    catch (e) { toast.error(errorMessage(e)); } finally { setSyncing(false); }
  };
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Pricing plans" description="Edit prices, limits and features. Paid plans need a matching Razorpay plan before customers can check out."
        actions={<Button variant="secondary" icon={RefreshCw} loading={syncing} onClick={sync}>Sync with Razorpay</Button>} />
      {loading ? <Skeleton className="h-64 rounded-xl" /> : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[820px] text-sm">
            <thead><tr className="border-b border-line text-left text-[13px] text-muted">{['Plan', 'Monthly', 'Yearly', 'Workspaces', 'Projects', 'Members', 'Storage', 'Razorpay', ''].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {data.items.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3"><p className="font-medium">{p.name}</p>{!p.isActive && <Badge tone="outline">Hidden</Badge>}</td>
                  <td className="px-4 py-3 tabular-nums">{rupees(p.priceMonthly)}</td><td className="px-4 py-3 tabular-nums">{rupees(p.priceYearly)}</td>
                  <td className="px-4 py-3">{limitText(p.maxWorkspaces)}</td><td className="px-4 py-3">{limitText(p.maxProjects)}</td><td className="px-4 py-3">{limitText(p.maxMembers)}</td>
                  <td className="px-4 py-3">{p.storageMb >= 1024 ? `${p.storageMb / 1024} GB` : `${p.storageMb} MB`}</td>
                  <td className="px-4 py-3">{p.code === 'FREE' ? <span className="text-muted">Not needed</span> : p.razorpayPlanIdMonthly && p.razorpayPlanIdYearly ? <Badge tone="lagoon">Synced</Badge> : <Badge tone="marigold">Needs sync</Badge>}</td>
                  <td className="px-4 py-3 text-right"><Button size="sm" variant="secondary" onClick={() => setEditing(p)}>Edit</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <PlanEditor plan={editing} onClose={() => setEditing(null)} onSaved={() => reload({ silent: true })} />}
    </>
  );
}
