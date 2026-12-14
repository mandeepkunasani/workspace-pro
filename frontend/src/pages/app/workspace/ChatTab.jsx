import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, MessageSquare } from 'lucide-react';
import useApi from '../../../lib/useApi';
import { errorMessage } from '../../../lib/api';
import api from '../../../lib/api';
import { timeAgo } from '../../../lib/format';
import { useAuth } from '../../../context/AuthContext';
import { useSocket, useSocketEvent } from '../../../context/SocketContext';
import { useToast } from '../../../context/ToastContext';
import { Avatar, Button, EmptyState, ErrorState, Skeleton, cx } from '../../../components/ui';

export default function ChatTab({ workspace }) {
  const { user } = useAuth();
  const socket = useSocket();
  const toast = useToast();
  const { data, setData, loading, error, reload } = useApi(`/workspaces/${workspace.id}/chat`);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(null);
  const [sending, setSending] = useState(false);
  const bottom = useRef(null);
  const typingTimer = useRef(null);
  const lastTypingSent = useRef(0);

  useSocketEvent('chat:message', (m) => {
    if (m.workspaceId !== workspace.id) return;
    setData((d) => (d && !d.items.some((x) => x.id === m.id) ? { items: [...d.items, m] } : d));
    setTyping(null);
  }, [workspace.id]);
  useSocketEvent('chat:typing', ({ workspaceId, user: u }) => {
    if (workspaceId !== workspace.id || u.id === user.id) return;
    setTyping(u.name);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(null), 2500);
  }, [workspace.id]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [data?.items.length]);

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    const done = (msg) => { setText(''); setSending(false); if (msg) setData((d) => (d.items.some((x) => x.id === msg.id) ? d : { items: [...d.items, msg] })); };
    if (socket?.connected) {
      socket.emit('chat:send', { workspaceId: workspace.id, body }, (ack) => { if (ack?.ok) done(ack.message); else { setSending(false); toast.error(ack?.error || 'Message not sent'); } });
    } else {
      try { done((await api.post(`/workspaces/${workspace.id}/chat`, { body })).data.message); } catch (err) { setSending(false); toast.error(errorMessage(err)); }
    }
  };
  const onType = (v) => {
    setText(v);
    if (socket && Date.now() - lastTypingSent.current > 1500) { lastTypingSent.current = Date.now(); socket.emit('chat:typing', { workspaceId: workspace.id }); }
  };

  if (error?.code === 'PLAN_FEATURE') {
    return <EmptyState icon={MessageSquare} title="Team chat is a Pro feature" action={<Link to="/billing"><Button variant="dark">See plans</Button></Link>}>The workspace owner can upgrade to Pro or Enterprise to turn on real-time chat for everyone here.</EmptyState>;
  }
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div className="flex h-[calc(100vh-290px)] min-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
        {loading ? [1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-2/3" />)
          : !data.items.length ? <p className="py-16 text-center text-sm text-muted">No messages yet. Say hello to {workspace.name}.</p>
          : data.items.map((m, i) => {
            const mine = m.authorId === user.id;
            const grouped = data.items[i - 1]?.authorId === m.authorId && new Date(m.createdAt) - new Date(data.items[i - 1].createdAt) < 5 * 60e3;
            return (
              <div key={m.id} className={cx('flex gap-3', mine && 'flex-row-reverse', grouped && '-mt-2.5')}>
                <div className="w-8 shrink-0">{!grouped && <Avatar user={m.author} size={32} />}</div>
                <div className={cx('max-w-[75%]', mine && 'text-right')}>
                  {!grouped && <p className="mb-1 text-[12px] text-muted"><b className="font-medium text-ink-2">{mine ? 'You' : m.author.name}</b> · {timeAgo(m.createdAt)}</p>}
                  <p className={cx('inline-block whitespace-pre-wrap break-words rounded-lg px-3.5 py-2 text-left text-sm', mine ? 'bg-ink text-canvas' : 'bg-surface-2 text-ink')}>{m.body}</p>
                </div>
              </div>
            );
          })}
        <div ref={bottom} />
      </div>
      <p className="h-5 px-5 text-[12px] text-muted">{typing ? `${typing} is typing…` : ''}</p>
      <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
        <label htmlFor="chat-input" className="sr-only">Message</label>
        <textarea id="chat-input" rows={1} value={text} onChange={(e) => onType(e.target.value)} maxLength={4000}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }}
          placeholder={`Message ${workspace.name}`} className="max-h-32 flex-1 resize-none rounded-md border border-line-strong bg-surface px-3 py-2 text-sm focus:border-lagoon focus:outline-none" />
        <Button type="submit" icon={Send} loading={sending} disabled={!text.trim()}>Send</Button>
      </form>
    </div>
  );
}
