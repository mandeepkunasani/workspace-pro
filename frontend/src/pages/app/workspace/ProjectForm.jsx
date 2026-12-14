import { useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorCode, errorMessage } from '../../../lib/api';
import { toDateInput } from '../../../lib/format';
import { Button, Input, Modal, Select, Textarea } from '../../../components/ui';

export const COLORS = ['#6366f1', '#1f8a86', '#e9a23b', '#ec4899', '#0ea5e9', '#84cc16', '#c2413b', '#64748b'];

export default function ProjectForm({ open, onClose, workspaceId, project, onSaved }) {
  const [form, setForm] = useState(() => ({
    name: project?.name || '', description: project?.description || '', color: project?.color || COLORS[0],
    deadline: toDateInput(project?.deadline), status: project?.status || 'ACTIVE',
  }));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setSaving(true); setError(null);
    const body = { name: form.name, description: form.description || null, color: form.color, deadline: form.deadline || null, ...(project ? { status: form.status } : {}) };
    try {
      const { data } = project ? await api.patch(`/projects/${project.id}`, body) : await api.post(`/workspaces/${workspaceId}/projects`, body);
      onSaved(data.project); onClose();
    } catch (err) { setError({ message: errorMessage(err), limit: errorCode(err) === 'PLAN_LIMIT' }); } finally { setSaving(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={project ? 'Edit project' : 'New project'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Project name" required minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Textarea label="Description" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Deadline" type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
          {project && <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="ACTIVE">Active</option><option value="COMPLETED">Completed</option><option value="ARCHIVED">Archived</option></Select>}
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-2">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => <button type="button" key={c} onClick={() => setForm({ ...form, color: c })} aria-label={`Colour ${c}`} aria-pressed={form.color === c} className="size-7 rounded-full ring-offset-2 ring-offset-surface transition aria-pressed:ring-2 aria-pressed:ring-ink" style={{ background: c }} />)}
          </div>
        </fieldset>
        {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error.message} {error.limit && <Link to="/billing" className="font-semibold underline">See plans</Link>}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving}>{project ? 'Save changes' : 'Create project'}</Button></div>
      </form>
    </Modal>
  );
}
