import { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';

// SVG presentation attributes can't resolve CSS variables reliably, so read the computed values per theme.
export function useChartColors() {
  const { theme } = useTheme();
  return useMemo(() => {
    const s = getComputedStyle(document.documentElement);
    const v = (n) => s.getPropertyValue(n).trim();
    return { marigold: v('--marigold'), lagoon: v('--lagoon'), todo: v('--slate-todo'), danger: v('--danger'), line: v('--line'), muted: v('--muted'), ink: v('--ink'), surface: v('--surface') };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}

export const axisProps = (c) => ({ stroke: c.line, tick: { fill: c.muted, fontSize: 12 }, tickLine: false, axisLine: false });

export function ChartTooltip({ active, payload, label, formatter = (v) => v, labelFormatter = (l) => l }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2 text-[13px] shadow-lg">
      <p className="mb-1 font-medium">{labelFormatter(label)}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-ink-2"><span className="size-2 rounded-full" style={{ background: p.color || p.fill }} />{p.name}: <b className="tabular-nums">{formatter(p.value, p.dataKey)}</b></p>
      ))}
    </div>
  );
}

export const shortDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const shortMonth = (m) => new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
