import { useEffect, useRef, useState } from 'react';
import { Download, FileUp, Paperclip, Trash2, X } from 'lucide-react';
import api, { downloadFile, errorMessage } from '../../../lib/api';
import useApi from '../../../lib/useApi';
import { bytes, can, dateTime, timeAgo, toDateInput, PRIORITY, STATUS } from '../../../lib/format';
import { useAuth } from '../../../context/AuthContext';
import { useSocketEvent } from '../../../context/SocketContext';
import { useToast } from '../../../context/ToastContext';
import { Avatar, Button, ConfirmDialog, Drawer, ErrorState, IconButton, Select, Skeleton, Spinner } from '../../../components/ui';

const ACCEPT = '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.csv,.md,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip';

export default function TaskDrawer({ taskId, role, members, onClose, onChanged, onDeleted }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data, setData, loading, error, reload } = useApi(`/tasks/${taskId}`);
  const [comment, setComment] = useState('');
  const [posting, setPosting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [draft, setDraft] = useState(null);
  const fileRef = useRef(null);
  const canEdit = can(role, 'MEMBER');
  const isAdmin = can(role, 'ADMIN');
  const task = data?.task;

  useEffect(() => { if (task) setDraft({ title: task.title, description: task.description || '' }); }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useSocketEvent('comment:created', (c) => c.taskId === taskId && c.authorId !== user.id && reload({ silent: true }), [taskId]);
  useSocketEvent('task:updated', (t) => t.id === taskId && reload({ silent: true }), [taskId]);
  useSocketEvent('task:deleted', ({ id }) => { if (id === taskId) { toast.info('This task was deleted'); onClose(); } }, [taskId]);

  const patch = async (body) => {
    try {
      const { data: res } = await api.patch(`/tasks/${taskId}`, body);
      setData((d) => ({ ...d, task: { ...d.task, ...res.task } }));
      onChanged(res.task);
    } catch (e) { toast.error(errorMessage(e)); reload({ silent: true }); }
  };
  const saveText = () => {
    if (!draft || !draft.title.trim()) return;
    if (draft.title !== task.title || (draft.description || '') !== (task.description || '')) patch({ title: draft.title.trim(), description: draft.description || null });
  };
  const addComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    setPosting(true);
    try {
      const { data: res } = await api.post(`/tasks/${taskId}/comments`, { body: comment });
      setData((d) => ({ ...d, task: { ...d.task, comments: [...d.task.comments, res.comment] } }));
      setComment('');
    } catch (err) { toast.error(errorMessage(err)); } finally { setPosting(false); }
  };
  const deleteComment = async (id) => {
    try { await api.delete(`/tasks/${taskId}/comments/${id}`); setData((d) => ({ ...d, task: { ...d.task, comments: d.task.comments.filter((c) => c.id !== id) } })); } catch (e) { toast.error(errorMessage(e)); }
  };
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error('Files can be up to 10 MB.'); return; }
    const body = new FormData(); body.append('file', file);
    setUploading(true);
    try {
      const { data: res } = await api.post(`/tasks/${taskId}/attachments`, body);
      setData((d) => ({ ...d, task: { ...d.task, attachments: [res.attachment, ...d.task.attachments] } }));
      toast.success(`Uploaded ${file.name}`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  };
  const deleteAttachment = async (a) => {
    try { await api.delete(`/attachments/${a.id}`); setData((d) => ({ ...d, task: { ...d.task, attachments: d.task.attachments.filter((x) => x.id !== a.id) } })); } catch (e) { toast.error(errorMessage(e)); }
  };
  const deleteTask = async () => {
    try { await api.delete(`/tasks/${taskId}`); toast.success('Task deleted'); onDeleted(taskId); } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <Drawer open onClose={onClose} title={task?.title || 'Task'}>
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="text-[13px] text-muted">{task ? `Created by ${task.createdBy.name} · ${timeAgo(task.createdAt)}` : ''}</span>
        <div className="flex gap-1">{canEdit && task && <IconButton label="Delete task" icon={Trash2} onClick={() => setConfirm(true)} />}<IconButton label="Close" icon={X} onClick={onClose} /></div>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {loading ? <div className="space-y-4"><Skeleton className="h-8" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>
          : error ? <ErrorState error={error} onRetry={reload} />
          : draft && (
            <div className="space-y-6">
              <div>
                <label htmlFor="task-title" className="sr-only">Title</label>
                <input id="task-title" disabled={!canEdit} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} onBlur={saveText} maxLength={200}
                  className="w-full rounded-md border border-transparent bg-transparent px-1 py-1 font-display text-[22px] font-semibold hover:border-line focus:border-lagoon focus:outline-none disabled:hover:border-transparent" />
                <label htmlFor="task-desc" className="sr-only">Description</label>
                <textarea id="task-desc" disabled={!canEdit} rows={4} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} onBlur={saveText} placeholder={canEdit ? 'Add a description…' : 'No description'}
                  className="mt-2 w-full resize-y rounded-md border border-transparent bg-transparent px-1 py-1 text-sm leading-relaxed text-ink-2 hover:border-line focus:border-lagoon focus:outline-none disabled:hover:border-transparent" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Select label="Status" disabled={!canEdit} value={task.status} onChange={(e) => patch({ status: e.target.value })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
                <Select label="Priority" disabled={!canEdit} value={task.priority} onChange={(e) => patch({ priority: e.target.value })}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
                <Select label="Assignee" disabled={!canEdit} value={task.assigneeId || ''} onChange={(e) => patch({ assigneeId: e.target.value || null })}>
                  <option value="">Unassigned</option>{members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}
                </Select>
                <div className="space-y-1.5">
                  <label htmlFor="task-due" className="block text-[13px] font-medium text-ink-2">Due date</label>
                  <input id="task-due" type="date" disabled={!canEdit} value={toDateInput(task.dueDate)} onChange={(e) => patch({ dueDate: e.target.value || null })} className="h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-sm" />
                </div>
              </div>
              {task.completedAt && <p className="text-[13px] text-lagoon">Completed {dateTime(task.completedAt)}</p>}

              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold"><Paperclip size={15} />Attachments <span className="font-normal text-muted">{task.attachments.length}</span></h3>
                  {canEdit && <>
                    <input ref={fileRef} type="file" accept={ACCEPT} className="sr-only" id="task-file" onChange={(e) => upload(e.target.files[0])} />
                    <Button size="sm" variant="secondary" icon={FileUp} loading={uploading} onClick={() => fileRef.current.click()}>Upload</Button>
                  </>}
                </div>
                {!task.attachments.length ? <p className="text-[13px] text-muted">No files. Images, PDFs, Office documents and ZIPs up to 10 MB.</p> : (
                  <ul className="divide-y divide-line rounded-lg border border-line">
                    {task.attachments.map((a) => (
                      <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                        <div className="min-w-0 flex-1"><p className="truncate text-sm">{a.fileName}</p><p className="text-[12px] text-muted">{bytes(a.size)} · {a.uploadedBy.name} · {timeAgo(a.createdAt)}</p></div>
                        <IconButton label={`Download ${a.fileName}`} icon={Download} onClick={() => downloadFile(`/attachments/${a.id}/download`, a.fileName).catch((e) => toast.error(errorMessage(e)))} />
                        {(a.uploadedById === user.id || isAdmin) && canEdit && <IconButton label={`Delete ${a.fileName}`} icon={Trash2} onClick={() => deleteAttachment(a)} />}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold">Comments <span className="font-normal text-muted">{task.comments.length}</span></h3>
                <ul className="space-y-4">
                  {task.comments.map((c) => (
                    <li key={c.id} className="group flex gap-3">
                      <Avatar user={c.author} size={28} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px]"><b className="font-medium">{c.author.name}</b> <span className="text-muted">{timeAgo(c.createdAt)}</span>
                          {(c.authorId === user.id || isAdmin) && canEdit && <button onClick={() => deleteComment(c.id)} className="ml-2 text-[12px] text-muted opacity-0 hover:text-danger group-hover:opacity-100 focus:opacity-100">Delete</button>}</p>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink-2">{c.body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                {canEdit && (
                  <form onSubmit={addComment} className="mt-4 space-y-2">
                    <label htmlFor="new-comment" className="sr-only">Add a comment</label>
                    <textarea id="new-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={5000} placeholder="Write a comment…" className="w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm focus:border-lagoon focus:outline-none" />
                    <div className="flex justify-end">{posting ? <Spinner /> : <Button size="sm" type="submit" disabled={!comment.trim()}>Post comment</Button>}</div>
                  </form>
                )}
              </section>
            </div>
          )}
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Delete task" confirmLabel="Delete task" onConfirm={deleteTask}>
        Delete “{task?.title}” with its comments and attachments?
      </ConfirmDialog>
    </Drawer>
  );
}
