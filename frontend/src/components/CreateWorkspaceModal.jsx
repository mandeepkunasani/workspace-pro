import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api, { errorMessage, errorCode } from '../lib/api';
import { useWorkspaces } from '../context/WorkspacesContext';
import { useToast } from '../context/ToastContext';
import { Button, Input, Modal, Textarea } from './ui';

export default function CreateWorkspaceModal({ open, onClose }) {
  const [form, setForm] = useState({ name: '', description: '' });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const { reload } = useWorkspaces();
  const toast = useToast();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      const { data } = await api.post('/workspaces', form);
      await reload({ silent: true });
      toast.success(`Created ${data.workspace.name}`);
      setForm({ name: '', description: '' });
      onClose();
      navigate(`/workspaces/${data.workspace.id}`);
    } catch (err) {
      setError({ message: errorMessage(err), limit: errorCode(err) === 'PLAN_LIMIT' });
    } finally { setSaving(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="New workspace">
      <form onSubmit={submit} className="space-y-4" id="ws-form">
        <Input label="Name" required minLength={2} maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Design Team" />
        <Textarea label="Description" rows={3} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What does this team work on?" />
        {error && (
          <div className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
            {error.message} {error.limit && <Link to="/billing" onClick={onClose} className="font-semibold underline">See plans</Link>}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Create workspace</Button>
        </div>
      </form>
    </Modal>
  );
}
