import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, FolderKanban, Plus } from 'lucide-react';
import useApi from '../../../lib/useApi';
import { can, date } from '../../../lib/format';
import { useSocketEvent } from '../../../context/SocketContext';
import { useToast } from '../../../context/ToastContext';
import { Badge, Button, EmptyState, ErrorState, ProgressRail, Skeleton, cx } from '../../../components/ui';
import ProjectForm from './ProjectForm';

const FILTERS = [{ v: '', l: 'All' }, { v: 'ACTIVE', l: 'Active' }, { v: 'COMPLETED', l: 'Completed' }, { v: 'ARCHIVED', l: 'Archived' }];

export default function ProjectsTab({ workspace, role }) {
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const toast = useToast();
  const { data, loading, error, reload, setData } = useApi(`/workspaces/${workspace.id}/projects`, { params: status ? { status } : undefined });
  useSocketEvent('project:created', () => reload({ silent: true }), [reload]);
  useSocketEvent('project:updated', () => reload({ silent: true }), [reload]);
  useSocketEvent('project:deleted', ({ id }) => setData((d) => d && { items: d.items.filter((p) => p.id !== id) }), []);
  useSocketEvent('task:created', () => reload({ silent: true }), [reload]);
  useSocketEvent('task:updated', () => reload({ silent: true }), [reload]);
  useSocketEvent('task:deleted', () => reload({ silent: true }), [reload]);

  const limit = workspace.ownerPlan.maxProjects;
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-surface-2 p-1">
          {FILTERS.map((f) => <button key={f.v} onClick={() => setStatus(f.v)} className={cx('rounded-md px-3 py-1.5 text-[13px] font-medium transition', status === f.v ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>{f.l}</button>)}
        </div>
        <div className="flex items-center gap-3">
          {limit !== null && <span className="text-[13px] text-muted">{workspace._count.projects} of {limit} projects on {workspace.ownerPlan.name}</span>}
          {can(role, 'MEMBER') && <Button icon={Plus} onClick={() => setCreating(true)}>New project</Button>}
        </div>
      </div>

      {loading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-44 rounded-xl" />)}</div>
        : error ? <ErrorState error={error} onRetry={reload} />
        : !data.items.length ? (
          <EmptyState icon={FolderKanban} title={status ? 'No projects with this status' : 'No projects yet'} action={!status && can(role, 'MEMBER') && <Button icon={Plus} onClick={() => setCreating(true)}>Create a project</Button>}>
            {status ? 'Try another filter.' : 'Projects hold your team’s Kanban board, deadlines and progress.'}
          </EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map((p) => {
              const overdue = p.deadline && p.status === 'ACTIVE' && new Date(p.deadline) < new Date();
              return (
                <Link key={p.id} to={`/projects/${p.id}`} className="group flex flex-col rounded-xl border border-line bg-surface p-5 transition hover:border-line-strong">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5"><span className="size-3 shrink-0 rounded-sm" style={{ background: p.color }} /><h3 className="truncate text-[17px] font-semibold group-hover:underline">{p.name}</h3></div>
                    {p.status !== 'ACTIVE' && <Badge tone={p.status === 'COMPLETED' ? 'lagoon' : 'neutral'}>{p.status === 'COMPLETED' ? 'Completed' : 'Archived'}</Badge>}
                  </div>
                  <p className="mt-1.5 line-clamp-2 min-h-[2.6em] text-sm text-muted">{p.description || 'No description'}</p>
                  <div className="mt-5 flex items-baseline justify-between">
                    <span className="font-display text-2xl font-semibold tabular-nums">{p.progress}%</span>
                    <span className="text-[13px] text-muted">{p.taskCounts.COMPLETED}/{p.taskCounts.total} tasks</span>
                  </div>
                  <ProgressRail counts={p.taskCounts} className="mt-2" />
                  <p className={cx('mt-4 flex items-center gap-1.5 text-[12px]', overdue ? 'text-danger' : 'text-muted')}><CalendarDays size={13} />{p.deadline ? `${overdue ? 'Overdue since' : 'Due'} ${date(p.deadline)}` : 'No deadline'}</p>
                </Link>
              );
            })}
          </div>
        )}
      {creating && <ProjectForm open onClose={() => setCreating(false)} workspaceId={workspace.id} onSaved={(p) => { toast.success(`Created ${p.name}`); reload({ silent: true }); }} />}
    </>
  );
}
