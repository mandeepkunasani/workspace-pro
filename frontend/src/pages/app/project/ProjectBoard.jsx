import { useCallback, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowLeft, CalendarDays, MessageSquare, Paperclip, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import api, { errorMessage } from '../../../lib/api';
import useApi from '../../../lib/useApi';
import { can, date, isOverdue, PRIORITY, STATUS } from '../../../lib/format';
import { useSocketEvent, useWorkspaceRoom } from '../../../context/SocketContext';
import { useToast } from '../../../context/ToastContext';
import { Avatar, Badge, Button, ConfirmDialog, ErrorState, IconButton, ProgressRail, Skeleton, cx } from '../../../components/ui';
import ProjectForm from '../workspace/ProjectForm';
import TaskForm from './TaskForm';
import TaskDrawer from './TaskDrawer';

const COLUMNS = ['TODO', 'IN_PROGRESS', 'COMPLETED'];

function TaskCard({ task, onOpen, dragging, overlay }) {
  const overdue = isOverdue(task);
  return (
    <div className={cx('rounded-lg border border-line bg-surface p-3.5 text-left', overlay && 'rotate-[1.5deg] shadow-xl', dragging && 'opacity-40')}>
      <div className="flex items-start justify-between gap-2">
        <button onClick={onOpen} className="text-left text-sm font-medium leading-snug hover:underline">{task.title}</button>
        {task.assignee && <Avatar user={task.assignee} size={24} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <Badge className={PRIORITY[task.priority].cls}>{PRIORITY[task.priority].label}</Badge>
        {task.dueDate && <span className={cx('inline-flex items-center gap-1', overdue && 'font-medium text-danger')}><CalendarDays size={12} />{date(task.dueDate, { year: undefined })}</span>}
        {task._count?.comments > 0 && <span className="inline-flex items-center gap-1"><MessageSquare size={12} />{task._count.comments}</span>}
        {task._count?.attachments > 0 && <span className="inline-flex items-center gap-1"><Paperclip size={12} />{task._count.attachments}</span>}
      </div>
    </div>
  );
}

function SortableTask({ task, disabled, onOpen }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, disabled });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} {...attributes} {...listeners}
      aria-roledescription="draggable task" className={cx(!disabled && 'cursor-grab active:cursor-grabbing', 'touch-manipulation')}>
      <TaskCard task={task} onOpen={onOpen} dragging={isDragging} />
    </li>
  );
}

function Column({ status, tasks, canEdit, onAdd, onOpen }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section className={cx('flex min-h-[300px] w-[85vw] shrink-0 flex-col rounded-xl bg-surface-2/70 sm:w-auto sm:shrink', isOver && 'ring-2 ring-lagoon/40')} aria-label={STATUS[status].label}>
      <header className="flex items-center justify-between px-3.5 pb-2 pt-3.5">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><span className="size-2.5 rounded-full" style={{ background: STATUS[status].color }} />{STATUS[status].label}<span className="font-normal text-muted">{tasks.length}</span></h2>
        {canEdit && <IconButton label={`Add task to ${STATUS[status].label}`} icon={Plus} onClick={() => onAdd(status)} className="size-7" />}
      </header>
      <SortableContext id={status} items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex flex-1 flex-col gap-2 px-2.5 pb-3">
          {tasks.map((t) => <SortableTask key={t.id} task={t} disabled={!canEdit} onOpen={() => onOpen(t.id)} />)}
          {!tasks.length && <li className="grid flex-1 place-items-center rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-[13px] text-muted">{canEdit ? 'Drop tasks here' : 'No tasks'}</li>}
        </ul>
      </SortableContext>
    </section>
  );
}

export default function ProjectBoard() {
  const { projectId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const project = useApi(`/projects/${projectId}`);
  const tasksApi = useApi(`/projects/${projectId}/tasks`);
  const [filters, setFilters] = useState({ search: '', assignee: '', priority: '' });
  const [activeId, setActiveId] = useState(null);
  const [adding, setAdding] = useState(null);
  const [editingProject, setEditingProject] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dragOrigin = useRef(null);
  const workspaceId = project.data?.project.workspace.id;
  useWorkspaceRoom(workspaceId);
  const members = useApi(workspaceId ? `/workspaces/${workspaceId}/members` : null);

  const tasks = tasksApi.data?.items || [];
  const setTasks = useCallback((fn) => tasksApi.setData((d) => ({ items: typeof fn === 'function' ? fn(d?.items || []) : fn })), [tasksApi]);
  const role = project.data?.myRole;
  const canEdit = can(role, 'MEMBER');

  // Live updates from teammates (ignored mid-drag to avoid fighting the user)
  const upsert = (t) => { if (t.projectId !== projectId || activeId) return; setTasks((list) => (list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? { ...x, ...t } : x)) : [...list, t])); };
  useSocketEvent('task:created', upsert, [projectId, activeId]);
  useSocketEvent('task:updated', upsert, [projectId, activeId]);
  useSocketEvent('task:deleted', ({ id }) => setTasks((list) => list.filter((t) => t.id !== id)), []);
  useSocketEvent('project:updated', (p) => p.id === projectId && project.reload({ silent: true }), [projectId]);
  useSocketEvent('project:deleted', ({ id }) => { if (id === projectId) { toast.info('This project was deleted'); navigate(`/workspaces/${workspaceId}`); } }, [projectId, workspaceId]);

  const visible = useMemo(() => tasks.filter((t) => (!filters.search || t.title.toLowerCase().includes(filters.search.toLowerCase()))
    && (!filters.assignee || (filters.assignee === 'none' ? !t.assigneeId : t.assigneeId === filters.assignee))
    && (!filters.priority || t.priority === filters.priority)), [tasks, filters]);
  const byColumn = useMemo(() => Object.fromEntries(COLUMNS.map((c) => [c, visible.filter((t) => t.status === c).sort((a, b) => a.position - b.position)])), [visible]);
  const counts = useMemo(() => Object.fromEntries(COLUMNS.map((c) => [c, tasks.filter((t) => t.status === c).length])), [tasks]);
  const filtered = filters.search || filters.assignee || filters.priority;

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const columnOf = (id) => (COLUMNS.includes(id) ? id : tasks.find((t) => t.id === id)?.status);

  const onDragStart = ({ active }) => { setActiveId(active.id); dragOrigin.current = tasks; };
  const onDragOver = ({ active, over }) => {
    if (!over) return;
    const from = columnOf(active.id); const to = columnOf(over.id);
    if (!from || !to || from === to) return;
    // Move the card into the other column so the list re-flows while dragging
    setTasks((list) => list.map((t) => (t.id === active.id ? { ...t, status: to, position: Number.MAX_SAFE_INTEGER } : t)));
  };
  const onDragEnd = async ({ active, over }) => {
    setActiveId(null);
    if (!over) { setTasks(dragOrigin.current); return; }
    const to = columnOf(over.id);
    const original = dragOrigin.current.find((t) => t.id === active.id);
    const column = tasks.filter((t) => t.status === to).sort((a, b) => a.position - b.position);
    const oldIndex = column.findIndex((t) => t.id === active.id);
    const overIndex = COLUMNS.includes(over.id) ? column.length - 1 : column.findIndex((t) => t.id === over.id);
    const ordered = arrayMove(column, oldIndex, overIndex < 0 ? column.length - 1 : overIndex);
    const index = ordered.findIndex((t) => t.id === active.id);
    if (original.status === to && index === dragOrigin.current.filter((t) => t.status === to).sort((a, b) => a.position - b.position).findIndex((t) => t.id === active.id)) return;
    // Optimistic order: renumber locally, server returns the authoritative position
    setTasks((list) => list.map((t) => { const i = ordered.findIndex((o) => o.id === t.id); return i >= 0 ? { ...t, status: to, position: i } : t; }));
    try {
      const { data } = await api.post(`/tasks/${active.id}/move`, { status: to, index });
      setTasks((list) => list.map((t) => (t.id === data.task.id ? data.task : t)));
      tasksApi.reload({ silent: true });
      project.reload({ silent: true });
    } catch (e) {
      setTasks(dragOrigin.current);
      toast.error(errorMessage(e));
    }
  };

  const deleteProject = async () => {
    try { await api.delete(`/projects/${projectId}`); toast.success('Project deleted'); navigate(`/workspaces/${workspaceId}`); } catch (e) { toast.error(errorMessage(e)); setConfirmDelete(false); }
  };

  if (project.loading) return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-3 w-full" /><div className="grid gap-4 sm:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-96 rounded-xl" />)}</div></div>;
  if (project.error) return <ErrorState error={project.error} onRetry={project.reload} />;
  const p = project.data.project;
  const taskId = params.get('task');
  const activeTask = tasks.find((t) => t.id === activeId);

  return (
    <>
      <Link to={`/workspaces/${p.workspace.id}`} className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink"><ArrowLeft size={14} />{p.workspace.name}</Link>
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3"><span className="size-3.5 rounded" style={{ background: p.color }} /><h1 className="truncate text-[28px] font-semibold">{p.name}</h1>
            {p.status !== 'ACTIVE' && <Badge tone={p.status === 'COMPLETED' ? 'lagoon' : 'neutral'}>{p.status === 'COMPLETED' ? 'Completed' : 'Archived'}</Badge>}</div>
          {p.description && <p className="mt-1 max-w-3xl text-sm text-muted">{p.description}</p>}
          <div className="mt-4 flex max-w-2xl items-center gap-4">
            <span className="font-display text-xl font-semibold tabular-nums">{p.progress}%</span>
            <ProgressRail counts={counts} height={10} className="flex-1" />
            <span className="whitespace-nowrap text-[13px] text-muted">{p.deadline ? `Due ${date(p.deadline)}` : 'No deadline'}</span>
          </div>
        </div>
        <div className="flex gap-2">
          {canEdit && <Button variant="secondary" icon={Pencil} onClick={() => setEditingProject(true)}>Edit</Button>}
          {can(role, 'ADMIN') && <Button variant="ghost" icon={Trash2} onClick={() => setConfirmDelete(true)}>Delete</Button>}
          {canEdit && <Button icon={Plus} onClick={() => setAdding('TODO')}>New task</Button>}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative">
          <span className="sr-only">Search tasks</span>
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Search tasks" className="h-9 w-56 rounded-md border border-line-strong bg-surface pl-8 pr-3 text-sm focus:border-lagoon focus:outline-none" />
        </label>
        <select aria-label="Filter by assignee" value={filters.assignee} onChange={(e) => setFilters({ ...filters, assignee: e.target.value })} className="h-9 rounded-md border border-line-strong bg-surface px-2 text-sm">
          <option value="">Everyone</option><option value="none">Unassigned</option>
          {members.data?.items.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}
        </select>
        <select aria-label="Filter by priority" value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value })} className="h-9 rounded-md border border-line-strong bg-surface px-2 text-sm">
          <option value="">Any priority</option>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        {filtered && <Button size="sm" variant="ghost" className="h-9" onClick={() => setFilters({ search: '', assignee: '', priority: '' })}>Clear filters</Button>}
        {!canEdit && <span className="ml-auto self-center text-[13px] text-muted">You have view-only access.</span>}
      </div>

      {tasksApi.error ? <ErrorState error={tasksApi.error} onRetry={tasksApi.reload} /> : tasksApi.loading ? (
        <div className="grid gap-4 sm:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-96 rounded-xl" />)}</div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => { setActiveId(null); setTasks(dragOrigin.current); }}>
          <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            {COLUMNS.map((c) => <Column key={c} status={c} tasks={byColumn[c]} canEdit={canEdit && !filtered} onAdd={setAdding} onOpen={(id) => setParams({ task: id })} />)}
          </div>
          <DragOverlay>{activeTask ? <TaskCard task={activeTask} overlay /> : null}</DragOverlay>
        </DndContext>
      )}
      {canEdit && filtered && <p className="text-[13px] text-muted">Drag-and-drop is paused while filters are on.</p>}

      {adding && <TaskForm open status={adding} projectId={projectId} members={members.data?.items || []} onClose={() => setAdding(null)}
        onSaved={(t) => { setTasks((list) => (list.some((x) => x.id === t.id) ? list : [...list, t])); toast.success('Task created'); project.reload({ silent: true }); }} />}
      {editingProject && <ProjectForm open project={p} onClose={() => setEditingProject(false)} onSaved={() => { project.reload({ silent: true }); toast.success('Project saved'); }} />}
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete project" confirmLabel="Delete project" onConfirm={deleteProject}>
        Delete <b>{p.name}</b> and its {tasks.length} tasks, comments and files? This can't be undone.
      </ConfirmDialog>
      {taskId && <TaskDrawer taskId={taskId} role={role} members={members.data?.items || []} onClose={() => setParams({})}
        onChanged={(t) => { setTasks((list) => list.map((x) => (x.id === t.id ? { ...x, ...t } : x))); project.reload({ silent: true }); }}
        onDeleted={(id) => { setTasks((list) => list.filter((t) => t.id !== id)); setParams({}); project.reload({ silent: true }); }} />}
    </>
  );
}
