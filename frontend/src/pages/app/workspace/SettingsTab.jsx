import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errorMessage } from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import { useWorkspaces } from '../../../context/WorkspacesContext';
import { Button, ConfirmDialog, Input, Panel, Textarea } from '../../../components/ui';

export default function SettingsTab({ workspace, role, reload }) {
  const [form, setForm] = useState({ name: workspace.name, description: workspace.description || '' });
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();
  const { reload: reloadWorkspaces } = useWorkspaces();

  const save = async (e) => {
    e.preventDefault(); setSaving(true);
    try { await api.patch(`/workspaces/${workspace.id}`, { name: form.name, description: form.description || null }); toast.success('Workspace saved'); reload({ silent: true }); reloadWorkspaces({ silent: true }); }
    catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };
  const remove = async () => {
    setDeleting(true);
    try { await api.delete(`/workspaces/${workspace.id}`); toast.success(`Deleted ${workspace.name}`); await reloadWorkspaces({ silent: true }); navigate('/dashboard'); }
    catch (err) { toast.error(errorMessage(err)); setDeleting(false); }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <Panel title="General">
        <form onSubmit={save} className="space-y-4">
          <Input label="Workspace name" required minLength={2} maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Textarea label="Description" rows={3} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Button type="submit" loading={saving}>Save changes</Button>
        </form>
      </Panel>
      {role === 'OWNER' && (
        <section className="rounded-xl border border-danger/40 p-5">
          <h2 className="text-[15px] font-semibold text-danger">Delete workspace</h2>
          <p className="mt-1 text-sm text-muted">Permanently deletes every project, task, comment, file and chat message in {workspace.name}. This can't be undone.</p>
          <Button variant="danger" className="mt-4" onClick={() => setConfirm(true)}>Delete workspace</Button>
        </section>
      )}
      <ConfirmDialog open={confirm} onClose={() => { setConfirm(false); setTyped(''); }} title="Delete workspace" confirmLabel="Delete permanently" loading={deleting} onConfirm={() => typed === workspace.name && remove()}>
        <p className="mb-3">Type <b>{workspace.name}</b> to confirm.</p>
        <Input aria-label="Workspace name" value={typed} onChange={(e) => setTyped(e.target.value)} />
        {typed && typed !== workspace.name && <p className="mt-2 text-[13px] text-danger">The name doesn't match.</p>}
      </ConfirmDialog>
    </div>
  );
}
