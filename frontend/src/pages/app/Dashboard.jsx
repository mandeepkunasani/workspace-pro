import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FolderPlus, ListChecks } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspaces } from '../../context/WorkspacesContext';
import useApi from '../../lib/useApi';
import { ROLE_LABEL } from '../../lib/format';
import { Button, EmptyState, ErrorState, PageHeader, Panel, Skeleton, Stat, StatStrip } from '../../components/ui';
import { ChartTooltip, axisProps, shortDate, useChartColors } from '../../components/charts';
import TaskRow from '../../components/TaskRow';
import CreateWorkspaceModal from '../../components/CreateWorkspaceModal';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export default function Dashboard() {
  const { user } = useAuth();
  const { workspaces, loading: wsLoading } = useWorkspaces();
  const stats = useApi('/analytics/me');
  const tasks = useApi('/tasks/mine');
  const c = useChartColors();
  const [creating, setCreating] = useState(false);

  if (!wsLoading && workspaces.length === 0) {
    return (
      <>
        <PageHeader title={`${greeting()}, ${user.name.split(' ')[0]}`} description="Set up a workspace for your team to start planning projects." />
        <EmptyState icon={FolderPlus} title="Create your first workspace" action={<Button onClick={() => setCreating(true)}>New workspace</Button>}>
          A workspace holds your team's projects, boards and chat. You can also accept an invitation to join an existing one.
        </EmptyState>
        <CreateWorkspaceModal open={creating} onClose={() => setCreating(false)} />
      </>
    );
  }

  const s = stats.data?.stats;
  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name.split(' ')[0]}`} description="Here's what needs your attention across your workspaces." />
      {stats.error ? <ErrorState error={stats.error} onRetry={stats.reload} /> : (
        <StatStrip loading={stats.loading} count={5}>
          {s && <>
            <Stat label="Assigned to you" value={s.openAssigned} sub="open tasks" />
            <Stat label="Overdue" value={s.overdue} tone={s.overdue ? 'danger' : undefined} sub={s.overdue ? 'past due date' : 'nothing late'} />
            <Stat label="Completed this week" value={s.completedThisWeek} tone="lagoon" sub="by you" />
            <Stat label="Active projects" value={s.projects} />
            <Stat label="Workspaces" value={s.workspaces} />
          </>}
        </StatStrip>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Your open tasks" padded={false} action={<span className="text-[13px] text-muted">{tasks.data?.items.length ?? ''}</span>}>
          {tasks.loading ? <div className="space-y-3 p-5">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-9" />)}</div>
            : tasks.error ? <div className="p-5"><ErrorState error={tasks.error} onRetry={tasks.reload} /></div>
            : !tasks.data.items.length ? <div className="p-5"><EmptyState icon={ListChecks} title="Nothing assigned to you">Tasks your team assigns to you appear here, soonest due date first.</EmptyState></div>
            : <div className="max-h-[460px] divide-y divide-line overflow-y-auto">{tasks.data.items.map((t) => <TaskRow key={t.id} task={t} />)}</div>}
        </Panel>

        <div className="space-y-6">
          <Panel title="Team completions, last 14 days">
            {stats.loading ? <Skeleton className="h-48" /> : stats.data && (
              <div className="h-48">
                <ResponsiveContainer>
                  <BarChart data={stats.data.completedSeries} margin={{ left: -24, right: 4, top: 4 }}>
                    <CartesianGrid vertical={false} stroke={c.line} />
                    <XAxis dataKey="date" {...axisProps(c)} tickFormatter={shortDate} interval={2} />
                    <YAxis allowDecimals={false} {...axisProps(c)} />
                    <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} content={<ChartTooltip labelFormatter={shortDate} />} />
                    <Bar dataKey="completed" name="Completed" fill={c.lagoon} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>
          <Panel title="Workspaces" padded={false}>
            <div className="divide-y divide-line">
              {workspaces.map((w) => (
                <Link key={w.id} to={`/workspaces/${w.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2">
                  <span className="grid size-8 place-items-center rounded-md bg-ink text-sm font-bold text-canvas">{w.name[0]}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{w.name}</p><p className="text-[12px] text-muted">{w._count.projects} projects, {w._count.members} members</p></div>
                  <span className="text-[12px] text-muted">{ROLE_LABEL[w.myRole]}</span>
                </Link>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
