import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useApi from '../../../lib/useApi';
import { PRIORITY, STATUS } from '../../../lib/format';
import { ErrorState, Panel, ProgressRail, Skeleton, Stat, StatStrip, Button } from '../../../components/ui';
import { ChartTooltip, axisProps, shortDate, useChartColors } from '../../../components/charts';

export default function AnalyticsTab({ workspace }) {
  const { data, loading, error, reload } = useApi(`/workspaces/${workspace.id}/analytics`);
  const c = useChartColors();
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const s = data?.stats;
  const statusCounts = Object.fromEntries((data?.tasksByStatus || []).map((r) => [r.status, r.count]));

  return (
    <div className="space-y-6">
      <StatStrip loading={loading} count={5}>
        {s && <>
          <Stat label="Completion rate" value={`${s.completionRate}%`} tone="lagoon" sub={`${s.completedTasks} of ${s.totalTasks} tasks`} />
          <Stat label="Active projects" value={s.activeProjects} sub={`${s.projects} total`} />
          <Stat label="Open tasks" value={s.totalTasks - s.completedTasks} />
          <Stat label="Overdue" value={s.overdue} tone={s.overdue ? 'danger' : undefined} />
          <Stat label="Members" value={s.members} />
        </>}
      </StatStrip>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Project completion">
          {loading ? <Skeleton className="h-40" /> : !data.projectCompletion.length ? <p className="text-sm text-muted">No projects yet.</p> : (
            <ul className="space-y-4">
              {data.projectCompletion.map((p) => (
                <li key={p.id}>
                  <div className="mb-1.5 flex justify-between gap-3 text-sm"><Link to={`/projects/${p.id}`} className="truncate font-medium hover:underline">{p.name}</Link><span className="shrink-0 tabular-nums text-muted">{p.progress}% · {p.completed}/{p.total}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full" style={{ width: `${p.progress}%`, background: p.color }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Tasks by status and priority">
          {loading ? <Skeleton className="h-40" /> : (
            <>
              <ProgressRail counts={statusCounts} height={14} showLegend />
              <div className="mt-6 h-40">
                <ResponsiveContainer>
                  <BarChart data={data.tasksByPriority.map((r) => ({ ...r, label: PRIORITY[r.priority].label }))} margin={{ left: -24 }}>
                    <CartesianGrid vertical={false} stroke={c.line} />
                    <XAxis dataKey="label" {...axisProps(c)} /><YAxis allowDecimals={false} {...axisProps(c)} />
                    <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} content={<ChartTooltip />} />
                    <Bar dataKey="count" name="Tasks" fill={c.marigold} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </Panel>
      </div>

      {!loading && !data.advanced && (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong p-6 sm:flex-row sm:items-center sm:justify-between">
          <div><h3 className="font-semibold">Advanced analytics</h3><p className="text-sm text-muted">Throughput over time, daily team activity and per-person workload are included in Pro and Enterprise.</p></div>
          <Link to="/billing"><Button variant="dark">Compare plans</Button></Link>
        </div>
      )}

      {data?.advanced && (
        <>
          <Panel title="Throughput, last 30 days">
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={data.advanced.throughput} margin={{ left: -24, right: 8 }} barGap={1}>
                  <CartesianGrid vertical={false} stroke={c.line} />
                  <XAxis dataKey="date" {...axisProps(c)} tickFormatter={shortDate} minTickGap={24} /><YAxis allowDecimals={false} {...axisProps(c)} />
                  <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} content={<ChartTooltip labelFormatter={shortDate} />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                  <Bar dataKey="created" name="Created" fill={c.marigold} radius={[2, 2, 0, 0]} />
                  <Bar dataKey="completed" name="Completed" fill={c.lagoon} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <div className="grid gap-6 xl:grid-cols-2">
            <Panel title="Team workload">
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={data.advanced.workload} layout="vertical" margin={{ left: 8, right: 8 }}>
                    <CartesianGrid horizontal={false} stroke={c.line} />
                    <XAxis type="number" allowDecimals={false} {...axisProps(c)} /><YAxis type="category" dataKey="name" width={110} {...axisProps(c)} />
                    <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} content={<ChartTooltip />} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                    <Bar dataKey="completed" name={STATUS.COMPLETED.label} stackId="a" fill={c.lagoon} />
                    <Bar dataKey="inProgress" name={STATUS.IN_PROGRESS.label} stackId="a" fill={c.marigold} />
                    <Bar dataKey="todo" name={STATUS.TODO.label} stackId="a" fill={c.todo} radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Daily activity">
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={data.advanced.activity} margin={{ left: -24 }}>
                    <CartesianGrid vertical={false} stroke={c.line} />
                    <XAxis dataKey="date" {...axisProps(c)} tickFormatter={shortDate} minTickGap={24} /><YAxis allowDecimals={false} {...axisProps(c)} />
                    <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} content={<ChartTooltip labelFormatter={shortDate} />} />
                    <Bar dataKey="events" name="Updates" fill={c.todo} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="activeMembers" name="Active members" fill={c.lagoon} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
