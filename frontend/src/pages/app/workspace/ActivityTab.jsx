import { useState } from 'react';
import { History } from 'lucide-react';
import api, { errorMessage } from '../../../lib/api';
import useApi from '../../../lib/useApi';
import { describeActivity, timeAgo, dateTime } from '../../../lib/format';
import { useSocketEvent } from '../../../context/SocketContext';
import { Avatar, Button, EmptyState, ErrorState, Panel, Skeleton } from '../../../components/ui';

export function ActivityFeed({ items }) {
  return (
    <ol className="divide-y divide-line">
      {items.map((a) => (
        <li key={a.id} className="flex gap-3 px-5 py-3">
          <Avatar user={a.actor || { name: 'System' }} size={28} />
          <div className="min-w-0 flex-1 text-sm">
            <p><b className="font-medium">{a.actor?.name || 'Someone'}</b> <span className="text-ink-2">{describeActivity(a)}</span></p>
            <p className="text-[12px] text-muted" title={dateTime(a.createdAt)}>{timeAgo(a.createdAt)}{a.project ? ` · ${a.project.name}` : ''}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function ActivityTab({ workspace }) {
  const { data, setData, loading, error, reload } = useApi(`/workspaces/${workspace.id}/activity`);
  const [more, setMore] = useState({ loading: false, done: false });
  useSocketEvent('activity:new', (a) => setData((d) => d && { items: [a, ...d.items] }), []);

  const loadMore = async () => {
    setMore({ loading: true, done: false });
    try {
      const { data: next } = await api.get(`/workspaces/${workspace.id}/activity`, { params: { cursor: data.items.at(-1).id } });
      setData((d) => ({ items: [...d.items, ...next.items] }));
      setMore({ loading: false, done: next.items.length < 30 });
    } catch (e) { setMore({ loading: false, done: false, error: errorMessage(e) }); }
  };

  if (loading) return <Skeleton className="h-80 rounded-xl" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data.items.length) return <EmptyState icon={History} title="No activity yet">Project, task, comment and member changes are recorded here as they happen.</EmptyState>;
  return (
    <Panel title="Activity history" padded={false} className="max-w-3xl">
      <ActivityFeed items={data.items} />
      {!more.done && data.items.length >= 30 && <div className="border-t border-line p-3 text-center"><Button size="sm" variant="secondary" loading={more.loading} onClick={loadMore}>Load older activity</Button></div>}
    </Panel>
  );
}
