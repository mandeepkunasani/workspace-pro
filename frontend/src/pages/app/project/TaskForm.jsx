import { useState } from 'react';
import api, { errorMessage } from '../../../lib/api';
import { PRIORITY, STATUS } from '../../../lib/format';
import { Button, Input, Modal, Select, Textarea } from '../../../components/ui';

export default function TaskForm({ open, onClose, projectId, status = 'TODO', members, onSaved }) {
  const [form, setForm] = useState({ title: '', description: '', status, priority: 'MEDIUM', dueDate: '', assigneeId: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setSaving(true); setError('');
    try {
      const { data } = await api.post(`/projects/${projectId}/tasks`, {
        ...form, description: form.description || null, dueDate: form.dueDate || null, assigneeId: form.assigneeId || null,
      });
      onSaved(data.task); onClose();
    } catch (err) { setError(errorMessage(err)); setSaving(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="New task">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Title" required maxLength={200} value={form.title} onChange={set('title')} placeholder="What needs to be done?" />
        <Textarea label="Description" rows={4} value={form.description} onChange={set('description')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Status" value={form.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
          <Select label="Priority" value={form.priority} onChange={set('priority')}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
          <Select label="Assignee" value={form.assigneeId} onChange={set('assigneeId')}><option value="">Unassigned</option>{members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}</Select>
          <Input label="Due date" type="date" value={form.dueDate} onChange={set('dueDate')} />
        </div>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving}>Create task</Button></div>
      </form>
    </Modal>
  );
}
