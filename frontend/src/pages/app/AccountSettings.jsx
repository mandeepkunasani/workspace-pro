import { useState } from 'react';
import { Monitor } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import useApi from '../../lib/useApi';
import { dateTime } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext';
import { Avatar, Badge, Button, Input, PageHeader, Panel, Skeleton, Textarea } from '../../components/ui';
import { passwordIssues } from '../auth/Signup';

const device = (ua = '') => {
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  return `${browser} on ${os}`;
};

export default function AccountSettings() {
  const { user, setUser } = useAuth();
  const { theme, toggle } = useTheme();
  const toast = useToast();
  const [profile, setProfile] = useState({ name: user.name, bio: user.bio || '', avatarUrl: user.avatarUrl || '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState(null);
  const [pwError, setPwError] = useState('');
  const sessions = useApi('/users/me/sessions');

  const saveProfile = async (e) => {
    e.preventDefault(); setSaving('profile');
    try { const { data } = await api.patch('/users/me', { name: profile.name, bio: profile.bio || null, avatarUrl: profile.avatarUrl || null }); setUser((u) => ({ ...u, ...data.user })); toast.success('Profile saved'); }
    catch (err) { toast.error(errorMessage(err)); } finally { setSaving(null); }
  };
  const changePassword = async (e) => {
    e.preventDefault();
    const issues = passwordIssues(pw.newPassword);
    if (issues.length) return setPwError(`New password needs ${issues.join(', ')}.`);
    setPwError(''); setSaving('pw');
    try { await api.post('/users/me/password', pw); setPw({ currentPassword: '', newPassword: '' }); toast.success('Password changed. Other devices were signed out.'); sessions.reload({ silent: true }); setUser((u) => ({ ...u, hasPassword: true })); }
    catch (err) { setPwError(errorMessage(err)); } finally { setSaving(null); }
  };
  const revoke = async (id) => {
    try { await api.delete(`/users/me/sessions/${id}`); sessions.setData((d) => ({ items: d.items.filter((s) => s.id !== id) })); toast.success('Signed out that device'); } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <>
      <PageHeader title="Account" description="Your profile, password and signed-in devices." />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
        <Panel title="Profile">
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="flex items-center gap-4"><Avatar user={{ ...user, ...profile }} size={56} /><div><p className="font-medium">{user.email}</p><div className="mt-1 flex gap-1.5">{user.emailVerified ? <Badge tone="lagoon">Verified</Badge> : <Badge tone="marigold">Not verified</Badge>}{user.googleLinked && <Badge>Google linked</Badge>}{user.role === 'ADMIN' && <Badge tone="marigold">Administrator</Badge>}</div></div></div>
            <Input label="Name" required minLength={2} maxLength={80} value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
            <Textarea label="Bio" rows={3} maxLength={280} value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} hint="Shown to teammates in your workspaces." />
            <Input label="Avatar image URL" type="url" placeholder="https://…" value={profile.avatarUrl} onChange={(e) => setProfile({ ...profile, avatarUrl: e.target.value })} hint="Must start with https://" />
            <Button type="submit" loading={saving === 'profile'}>Save profile</Button>
          </form>
        </Panel>
        <div className="space-y-6">
          <Panel title={user.hasPassword ? 'Change password' : 'Set a password'}>
            <form onSubmit={changePassword} className="space-y-4">
              {user.hasPassword && <Input label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />}
              <Input label="New password" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} hint="8+ characters with upper- and lowercase letters and a number." error={pwError} />
              <Button type="submit" loading={saving === 'pw'}>{user.hasPassword ? 'Change password' : 'Set password'}</Button>
            </form>
          </Panel>
          <Panel title="Appearance">
            <div className="flex items-center justify-between"><p className="text-sm text-ink-2">{theme === 'dark' ? 'Dark' : 'Light'} theme</p><Button size="sm" variant="secondary" onClick={toggle}>Use {theme === 'dark' ? 'light' : 'dark'} theme</Button></div>
          </Panel>
        </div>
        <Panel title="Signed-in devices" padded={false} className="lg:col-span-2">
          {sessions.loading ? <div className="p-5"><Skeleton className="h-12" /></div> : (
            <ul className="divide-y divide-line">
              {sessions.data?.items.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                  <Monitor size={18} className="text-muted" />
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium">{device(s.userAgent)} {s.current && <Badge tone="lagoon" className="ml-1">This device</Badge>}</p><p className="text-[12px] text-muted">Signed in {dateTime(s.createdAt)}{s.ipAddress ? ` from ${s.ipAddress}` : ''}</p></div>
                  {!s.current && <Button size="sm" variant="ghost" onClick={() => revoke(s.id)}>Sign out</Button>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
