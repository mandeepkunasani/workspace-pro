import { Check } from 'lucide-react';
import { rupees } from '../lib/format';
import { Button, cx } from './ui';

export function CycleToggle({ cycle, onChange }) {
  return (
    <div className="inline-flex rounded-lg bg-surface-2 p-1" role="radiogroup" aria-label="Billing cycle">
      {[['MONTHLY', 'Monthly'], ['YEARLY', 'Yearly, 2 months free']].map(([v, l]) => (
        <button key={v} role="radio" aria-checked={cycle === v} onClick={() => onChange(v)} className={cx('rounded-md px-3.5 py-1.5 text-[13px] font-medium transition', cycle === v ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>{l}</button>
      ))}
    </div>
  );
}

// action(plan) -> { label, onClick, disabled, variant, loading } | null
export default function PlanGrid({ plans, cycle, currentCode, action }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {plans.map((p) => {
        const price = cycle === 'YEARLY' ? p.priceYearly : p.priceMonthly;
        const featured = p.code === 'PRO';
        const a = action(p);
        return (
          <div key={p.code} className={cx('flex flex-col rounded-xl border bg-surface p-6', featured ? 'border-ink ring-1 ring-ink' : 'border-line')}>
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-semibold">{p.name}</h3>
              {currentCode === p.code ? <span className="rounded bg-lagoon-soft px-2 py-0.5 text-[12px] font-medium text-lagoon">Current plan</span>
                : featured && <span className="rounded bg-marigold-soft px-2 py-0.5 text-[12px] font-medium text-marigold-ink">Most teams pick this</span>}
            </div>
            <p className="mt-1 text-sm text-muted">{p.description}</p>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="font-display text-[40px] font-semibold leading-none tracking-tight">{price ? rupees(price) : '₹0'}</span>
              <span className="text-sm text-muted">{price ? (cycle === 'YEARLY' ? '/ year' : '/ month') : 'forever'}</span>
            </p>
            {cycle === 'YEARLY' && p.priceYearly > 0 && <p className="mt-1 text-[13px] text-muted">{rupees(Math.round(p.priceYearly / 1200) * 100)} a month, billed yearly</p>}
            <ul className="mt-6 flex-1 space-y-2.5 text-sm">
              {(p.features || []).map((f) => <li key={f} className="flex gap-2.5"><Check size={16} className="mt-0.5 shrink-0 text-lagoon" />{f}</li>)}
            </ul>
            {a && <Button className="mt-7 w-full" variant={a.variant || (featured ? 'primary' : 'secondary')} onClick={a.onClick} disabled={a.disabled} loading={a.loading}>{a.label}</Button>}
          </div>
        );
      })}
    </div>
  );
}
