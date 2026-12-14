import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, X } from 'lucide-react';
import api from '../../lib/api';
import useApi from '../../lib/useApi';
import { timeAgo } from '../../lib/format';
import { useSocketEvent } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { IconButton, Spinner, cx } from '../ui';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data, setData, loading, reload } = useApi('/notifications');
  const toast = useToast();
  const navigate = useNavigate();
  const ref = useRef(null);

  useSocketEvent('notification:new', (n) => {
    setData((d) => ({ items: [n, ...(d?.items || [])].slice(0, 30), unread: (d?.unread || 0) + 1 }));
    toast.info(n.title);
  }, [toast]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const markAll = async () => { await api.post('/notifications/read-all'); reload({ silent: true }); };
  const openItem = async (n) => {
    if (!n.readAt) { api.post(`/notifications/${n.id}/read`); setData((d) => ({ ...d, unread: Math.max(0, d.unread - 1), items: d.items.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)) })); }
    setOpen(false);
    if (n.link) navigate(n.link);
  };
  const remove = async (e, n) => {
    e.stopPropagation();
    await api.delete(`/notifications/${n.id}`);
    setData((d) => ({ unread: d.unread - (n.readAt ? 0 : 1), items: d.items.filter((x) => x.id !== n.id) }));
  };
  const unread = data?.unread || 0;

  return (
    <div className="relative" ref={ref}>
      <div className="relative">
        <IconButton label={`Notifications${unread ? ` (${unread} unread)` : ''}`} icon={Bell} onClick={() => setOpen((o) => !o)} aria-expanded={open} />
        {unread > 0 && <span className="pointer-events-none absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-marigold px-1 text-[10px] font-bold text-[#1b2230]">{unread > 9 ? '9+' : unread}</span>}
      </div>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-[min(380px,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-[15px] font-semibold">Notifications</h2>
            {unread > 0 && <button onClick={markAll} className="inline-flex items-center gap-1 text-[13px] text-lagoon hover:underline"><CheckCheck size={14} />Mark all read</button>}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {loading ? <div className="grid place-items-center py-10"><Spinner /></div>
              : !data?.items.length ? <p className="px-4 py-10 text-center text-sm text-muted">You're all caught up. Task assignments, invitations and billing updates show up here.</p>
              : data.items.map((n) => (
                <div key={n.id} role="button" tabIndex={0} onClick={() => openItem(n)} onKeyDown={(e) => e.key === 'Enter' && openItem(n)}
                  className={cx('group flex cursor-pointer gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-surface-2', !n.readAt && 'bg-marigold-soft/40')}>
                  <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-marigold')} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink">{n.title}</p>
                    {n.body && <p className="truncate text-[13px] text-muted">{n.body}</p>}
                    <p className="mt-0.5 text-[12px] text-muted">{timeAgo(n.createdAt)}</p>
                  </div>
                  <button onClick={(e) => remove(e, n)} aria-label="Delete notification" className="self-start text-muted opacity-0 hover:text-ink group-hover:opacity-100 focus:opacity-100"><X size={14} /></button>
                </div>
              ))}
          </div>
          <Link to="/invitations" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-2.5 text-center text-[13px] text-muted hover:text-ink">View invitations</Link>
        </div>
      )}
    </div>
  );
}
