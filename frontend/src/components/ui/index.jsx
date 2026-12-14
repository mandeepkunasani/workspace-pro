import { forwardRef, useEffect, useId, useRef } from 'react';
import { Loader2, X, Inbox, AlertTriangle } from 'lucide-react';
import { initials, STATUS } from '../../lib/format';

const cx = (...c) => c.filter(Boolean).join(' ');
export { cx };

const VARIANTS = {
  primary: 'bg-marigold text-[#1b2230] hover:brightness-95 font-semibold',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-surface-2',
  ghost: 'text-ink-2 hover:bg-surface-2',
  danger: 'bg-danger text-white hover:brightness-95 font-semibold',
  dark: 'bg-ink text-canvas hover:opacity-90 font-semibold',
};
const SIZES = { sm: 'h-8 px-3 text-[13px] gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-6 text-[15px] gap-2' };

export const Button = forwardRef(function Button({ variant = 'primary', size = 'md', loading, icon: Icon, className, children, disabled, ...props }, ref) {
  return (
    <button ref={ref} disabled={disabled || loading} className={cx('inline-flex items-center justify-center rounded-md font-medium transition disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap', VARIANTS[variant], SIZES[size], className)} {...props}>
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  );
});

export const IconButton = ({ label, icon: Icon, className, ...props }) => (
  <button aria-label={label} title={label} className={cx('inline-grid size-9 place-items-center rounded-md text-muted transition hover:bg-surface-2 hover:text-ink', className)} {...props}><Icon size={18} /></button>
);

export function Field({ label, error, hint, children, id }) {
  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={id} className="block text-[13px] font-medium text-ink-2">{label}</label>}
      {children}
      {error ? <p className="text-[13px] text-danger" role="alert">{error}</p> : hint ? <p className="text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}

const inputCls = 'w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-muted/70 transition focus:border-lagoon focus:outline-none focus:ring-2 focus:ring-lagoon/20 disabled:opacity-60';

export const Input = forwardRef(function Input({ label, error, hint, className, ...props }, ref) {
  const id = useId();
  return <Field label={label} error={error} hint={hint} id={id}><input id={id} ref={ref} aria-invalid={Boolean(error)} className={cx(inputCls, 'h-10', className)} {...props} /></Field>;
});
export const Textarea = forwardRef(function Textarea({ label, error, hint, className, rows = 4, ...props }, ref) {
  const id = useId();
  return <Field label={label} error={error} hint={hint} id={id}><textarea id={id} ref={ref} rows={rows} className={cx(inputCls, 'py-2 leading-relaxed', className)} {...props} /></Field>;
});
export const Select = forwardRef(function Select({ label, error, hint, className, children, ...props }, ref) {
  const id = useId();
  return <Field label={label} error={error} hint={hint} id={id}><select id={id} ref={ref} className={cx(inputCls, 'h-10 pr-8', className)} {...props}>{children}</select></Field>;
});

export function Spinner({ className }) { return <Loader2 className={cx('animate-spin text-muted', className)} size={20} />; }
export function Skeleton({ className }) { return <div className={cx('skeleton', className)} />; }

export function Avatar({ user, size = 32, className }) {
  const s = { width: size, height: size, fontSize: Math.max(10, size * 0.38) };
  if (user?.avatarUrl) return <img src={user.avatarUrl} alt="" style={s} className={cx('rounded-full object-cover', className)} referrerPolicy="no-referrer" />;
  // Stable hue per user
  const hue = [...(user?.id || user?.name || 'x')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return <span style={{ ...s, background: `hsl(${hue} 45% 88%)`, color: `hsl(${hue} 45% 28%)` }} className={cx('inline-grid shrink-0 place-items-center rounded-full font-semibold', className)} aria-hidden>{initials(user?.name)}</span>;
}

export function AvatarStack({ users = [], max = 4 }) {
  return (
    <div className="flex -space-x-1.5">
      {users.slice(0, max).map((u) => <Avatar key={u.id} user={u} size={30} className="ring-2 ring-canvas" />)}
      {users.length > max && <span className="inline-grid size-7 place-items-center rounded-full bg-surface-2 text-[11px] font-semibold text-muted ring-2 ring-surface">+{users.length - max}</span>}
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }) {
  const tones = { neutral: 'bg-surface-2 text-ink-2', marigold: 'bg-marigold-soft text-marigold-ink', lagoon: 'bg-lagoon-soft text-lagoon', danger: 'bg-danger-soft text-danger', outline: 'border border-line-strong text-muted' };
  // A className that sets its own background replaces the tone (e.g. priority colours)
  const own = /\bbg-/.test(className || '');
  return <span className={cx('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] font-medium', !own && tones[tone], className)}>{children}</span>;
}

// The signature element: a segmented rail showing to-do / in progress / done proportions
export function ProgressRail({ counts, height = 8, className, showLegend = false }) {
  const total = (counts?.TODO || 0) + (counts?.IN_PROGRESS || 0) + (counts?.COMPLETED || 0);
  const pct = (n) => (total ? (n / total) * 100 : 0);
  return (
    <div className={className}>
      <div className="flex w-full gap-[2px] overflow-hidden rounded-full bg-surface-2" style={{ height }} role="img"
        aria-label={total ? `${counts.COMPLETED} of ${total} tasks completed, ${counts.IN_PROGRESS} in progress` : 'No tasks yet'}>
        {['COMPLETED', 'IN_PROGRESS', 'TODO'].map((k) => pct(counts?.[k]) > 0 && (
          <span key={k} style={{ width: `${pct(counts[k])}%`, background: STATUS[k].color, opacity: k === 'TODO' ? 0.45 : 1 }} className="h-full transition-[width] duration-500" />
        ))}
      </div>
      {showLegend && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
          {['COMPLETED', 'IN_PROGRESS', 'TODO'].map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: STATUS[k].color }} />{STATUS[k].label} {counts?.[k] || 0}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong px-6 py-14 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-surface-2 text-muted"><Icon size={22} /></span>
      <h3 className="text-[17px] font-semibold">{title}</h3>
      {children && <p className="mt-1.5 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-line bg-surface px-6 py-12 text-center">
      <AlertTriangle className="mb-3 text-danger" size={24} />
      <p className="font-medium">{error?.message || 'This page failed to load.'}</p>
      {onRetry && <Button variant="secondary" size="sm" className="mt-4" onClick={() => onRetry()}>Try again</Button>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    setTimeout(() => ref.current?.querySelector('input,textarea,select,button')?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={cx('max-h-[92vh] w-full overflow-y-auto rounded-t-xl bg-surface shadow-2xl sm:rounded-xl', width)}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <IconButton label="Close" icon={X} onClick={onClose} />
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, children, width = 'max-w-xl' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <aside role="dialog" aria-modal="true" aria-label={title} className={cx('flex h-full w-full flex-col bg-surface shadow-2xl [animation:drawer-in_.18s_ease-out]', width)}>
        {children}
      </aside>
    </div>
  );
}

export function ConfirmDialog({ open, title, children, confirmLabel = 'Confirm', tone = 'danger', loading, onConfirm, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-md"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={tone} loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <div className="text-sm text-ink-2">{children}</div>
    </Modal>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-line" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cx('-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition', value === t.value ? 'border-marigold text-ink' : 'border-transparent text-muted hover:text-ink')}>
          {t.icon && <t.icon size={16} />}{t.label}{t.count !== undefined && <span className="rounded bg-surface-2 px-1.5 text-[11px] text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, description, actions, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {children}
        <h1 className="truncate text-[28px] font-semibold">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className, padded = true }) {
  return (
    <section className={cx('rounded-xl border border-line bg-surface', className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">{title}</h2>{action}
        </header>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className="min-w-0 px-5 py-4">
      <p className="text-[13px] text-muted">{label}</p>
      <p className={cx('mt-1 font-display text-[28px] font-semibold tabular-nums leading-none', tone === 'lagoon' && 'text-lagoon', tone === 'danger' && 'text-danger', tone === 'marigold' && 'text-marigold-ink')}>{value}</p>
      {sub && <p className="mt-1.5 text-[12px] text-muted">{sub}</p>}
    </div>
  );
}

// Stats share one panel separated by hairlines rather than separate floating cards
export function StatStrip({ children, loading, count = 4 }) {
  return (
    <div className="grid grid-cols-2 divide-line overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-[repeat(var(--n),minmax(0,1fr))] lg:divide-x [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-line lg:[&>*:nth-child(n+3)]:border-t-0" style={{ '--n': count }}>
      {loading ? Array.from({ length: count }).map((_, i) => <div key={i} className="px-5 py-4"><Skeleton className="h-3 w-20" /><Skeleton className="mt-3 h-7 w-16" /></div>) : children}
    </div>
  );
}

export function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-1 pt-4 text-sm text-muted">
      <span>Page {page} of {totalPages}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
        <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

export function Logo({ className, withText = true }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden><rect width="32" height="32" rx="7" fill="currentColor" className="text-ink" /><rect x="7" y="9" width="5" height="14" rx="1.5" fill="#E9A23B" /><rect x="14" y="9" width="5" height="10" rx="1.5" className="fill-canvas" /><rect x="21" y="9" width="5" height="6" rx="1.5" fill="#1F8A86" /></svg>
      {withText && <span className="font-display text-[17px] font-semibold tracking-tight">WorkSpace Pro</span>}
    </span>
  );
}
