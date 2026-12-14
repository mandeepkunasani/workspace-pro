import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import useApi from '../../lib/useApi';
import { rupees } from '../../lib/format';
import { ErrorState, PageHeader, Panel, Skeleton, Stat, StatStrip } from '../../components/ui';
import { ChartTooltip, axisProps, shortDate, shortMonth, useChartColors } from '../../components/charts';

export default function AdminOverview() {
  const { data, loading, error, reload } = useApi('/admin/analytics');
  const c = useChartColors();
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const s = data?.stats;
  const chart = (h = 'h-64') => (child) => (loading ? <Skeleton className={h} /> : <div className={h}><ResponsiveContainer>{child}</ResponsiveContainer></div>);

  return (
    <>
      <PageHeader title="Platform overview" description="Live figures from the production database." />
      <StatStrip loading={loading} count={4}>
        {s && <>
          <Stat label="Monthly recurring revenue" value={rupees(s.mrr, { compact: true })} tone="lagoon" sub={`${rupees(s.arr, { compact: true })} annual run rate`} />
          <Stat label="Total revenue" value={rupees(s.totalRevenue, { compact: true })} sub={`${s.payments} captured payments`} />
          <Stat label="Active subscriptions" value={s.activeSubscriptions} sub={`${s.paidUsers} paying, ${s.freeUsers} free users`} />
          <Stat label="Total users" value={s.totalUsers} sub={`${s.newUsers30} new in 30 days${s.blockedUsers ? `, ${s.blockedUsers} blocked` : ''}`} />
        </>}
      </StatStrip>
      <div className="mt-4"><StatStrip loading={loading} count={4}>
        {s && <>
          <Stat label="Active workspaces" value={s.activeWorkspaces} sub={`of ${s.totalWorkspaces}, active in 30 days`} />
          <Stat label="Projects" value={s.totalProjects} sub={`${s.projectCompletionRate}% completed`} />
          <Stat label="Completed tasks" value={s.completedTasks} sub={`of ${s.totalTasks} tasks`} />
          <Stat label="Task completion rate" value={`${s.taskCompletionRate}%`} tone="marigold" />
        </>}
      </StatStrip></div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Revenue by month">{chart()(
          <BarChart data={data?.revenue} margin={{ left: 0 }}>
            <CartesianGrid vertical={false} stroke={c.line} /><XAxis dataKey="month" tickFormatter={shortMonth} {...axisProps(c)} /><YAxis tickFormatter={(v) => rupees(v, { compact: true })} width={64} {...axisProps(c)} />
            <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} content={<ChartTooltip labelFormatter={shortMonth} formatter={(v) => rupees(v)} />} />
            <Bar dataKey="revenue" name="Revenue" fill={c.lagoon} radius={[3, 3, 0, 0]} />
          </BarChart>)}
        </Panel>
        <Panel title="Subscription growth">{chart()(
          <LineChart data={data?.subscriptionGrowth} margin={{ left: -20, right: 8 }}>
            <CartesianGrid vertical={false} stroke={c.line} /><XAxis dataKey="month" tickFormatter={shortMonth} {...axisProps(c)} /><YAxis allowDecimals={false} {...axisProps(c)} />
            <Tooltip content={<ChartTooltip labelFormatter={shortMonth} />} />
            <Line type="monotone" dataKey="subscriptions" name="New subscriptions" stroke={c.marigold} strokeWidth={2.5} dot={{ r: 3 }} />
          </LineChart>)}
        </Panel>
        <Panel title="Users">{chart()(
          <AreaChart data={data?.userGrowth} margin={{ left: -20, right: 8 }}>
            <CartesianGrid vertical={false} stroke={c.line} /><XAxis dataKey="month" tickFormatter={shortMonth} {...axisProps(c)} /><YAxis allowDecimals={false} {...axisProps(c)} />
            <Tooltip content={<ChartTooltip labelFormatter={shortMonth} />} /><Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
            <Area type="monotone" dataKey="totalUsers" name="Total users" stroke={c.ink} fill={c.ink} fillOpacity={0.06} strokeWidth={2} />
            <Area type="monotone" dataKey="users" name="Signups" stroke={c.marigold} fill={c.marigold} fillOpacity={0.2} strokeWidth={2} />
          </AreaChart>)}
        </Panel>
        <Panel title="Daily user activity, last 30 days">{chart()(
          <BarChart data={data?.userActivity} margin={{ left: -20 }}>
            <CartesianGrid vertical={false} stroke={c.line} /><XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axisProps(c)} /><YAxis allowDecimals={false} {...axisProps(c)} />
            <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} content={<ChartTooltip labelFormatter={shortDate} />} />
            <Bar dataKey="activeUsers" name="Active users" fill={c.lagoon} radius={[3, 3, 0, 0]} />
          </BarChart>)}
        </Panel>
      </div>
      <Panel title="Users by plan" className="mt-6">
        {loading ? <Skeleton className="h-10" /> : (
          <div className="grid gap-6 sm:grid-cols-3">
            {data.subscriptionsByPlan.map((p) => {
              const pct = s.totalUsers ? Math.round((p.count / s.totalUsers) * 100) : 0;
              return <div key={p.plan}><div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{p.plan[0] + p.plan.slice(1).toLowerCase()}</span><span className="tabular-nums text-muted">{p.count} · {pct}%</span></div><div className="h-2 rounded-full bg-surface-2"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: p.plan === 'FREE' ? c.todo : p.plan === 'PRO' ? c.marigold : c.lagoon }} /></div></div>;
            })}
          </div>
        )}
      </Panel>
    </>
  );
}
