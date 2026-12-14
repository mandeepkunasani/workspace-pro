import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { date, isOverdue, PRIORITY, STATUS } from '../lib/format';
import { Badge, cx } from './ui';

export default function TaskRow({ task }) {
  const overdue = isOverdue(task);
  return (
    <Link to={`/projects/${task.project.id}?task=${task.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-surface-2">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: STATUS[task.status].color }} title={STATUS[task.status].label} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{task.title}</p>
        <p className="truncate text-[12px] text-muted"><span className="mr-1.5 inline-block size-2 rounded-sm align-middle" style={{ background: task.project.color }} />{task.project.name}</p>
      </div>
      <Badge className={PRIORITY[task.priority].cls}>{PRIORITY[task.priority].label}</Badge>
      {task.dueDate && <span className={cx('hidden items-center gap-1 text-[12px] sm:flex', overdue ? 'font-medium text-danger' : 'text-muted')}><CalendarDays size={13} />{overdue ? 'Overdue · ' : ''}{date(task.dueDate, { year: undefined })}</span>}
    </Link>
  );
}
