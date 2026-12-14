import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Mail, CreditCard, Settings, Shield, Plus, Menu, X, Moon, Sun, LogOut, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useWorkspaces } from '../../context/WorkspacesContext';
import { useToast } from '../../context/ToastContext';
import api, { errorMessage } from '../../lib/api';
import NotificationBell from './NotificationBell';
import CreateWorkspaceModal from '../CreateWorkspaceModal';
import { Avatar, IconButton, Logo, Skeleton, cx } from '../ui';

const navCls = ({ isActive }) => cx('flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition', isActive ? 'bg-surface-2 font-medium text-ink' : 'text-ink-2 hover:bg-surface-2/70 hover:text-ink');

function Sidebar({ onNavigate, onCreate }) {
  const { user } = useAuth();
  const { workspaces, loading } = useWorkspaces();
  return (
    <nav className="flex h-full flex-col gap-6 overflow-y-auto px-3 py-4" aria-label="Main">
      <Link to="/dashboard" className="px-2" onClick={onNavigate}><Logo /></Link>
      <div className="space-y-0.5">
        <NavLink to="/dashboard" className={navCls} onClick={onNavigate}><LayoutDashboard size={17} />Dashboard</NavLink>
        <NavLink to="/invitations" className={navCls} onClick={onNavigate}><Mail size={17} />Invitations</NavLink>
        <NavLink to="/billing" className={navCls} onClick={onNavigate}><CreditCard size={17} />Billing</NavLink>
        <NavLink to="/settings" className={navCls} onClick={onNavigate}><Settings size={17} />Account</NavLink>
        {user?.role === 'ADMIN' && <NavLink to="/admin" className={navCls} onClick={onNavigate}><Shield size={17} />Admin panel</NavLink>}
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between px-2.5">
          <span className="text-[13px] font-medium text-muted">Workspaces</span>
          <button onClick={onCreate} className="grid size-6 place-items-center rounded text-muted hover:bg-surface-2 hover:text-ink" aria-label="New workspace" title="New workspace"><Plus size={15} /></button>
        </div>
        <div className="space-y-0.5">
          {loading ? [1, 2].map((i) => <Skeleton key={i} className="mx-2.5 my-2 h-5" />)
            : workspaces.length === 0 ? <p className="px-2.5 py-1 text-[13px] text-muted">No workspaces yet.</p>
            : workspaces.map((w) => (
              <NavLink key={w.id} to={`/workspaces/${w.id}`} className={navCls} onClick={onNavigate}>
                <span className="grid size-6 shrink-0 place-items-center rounded bg-ink text-[11px] font-bold text-canvas">{w.name[0]?.toUpperCase()}</span>
                <span className="truncate">{w.name}</span>
              </NavLink>
            ))}
        </div>
      </div>
      <div className="mt-auto rounded-lg border border-line p-3 text-[13px]">
        <p className="font-medium">{user?.plan?.name} plan</p>
        <Link to="/billing" onClick={onNavigate} className="text-lagoon hover:underline">{user?.plan?.code === 'FREE' ? 'Upgrade for more room' : 'Manage subscription'}</Link>
      </div>
    </nav>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    setTimeout(() => document.addEventListener('click', close), 0);
    return () => document.removeEventListener('click', close);
  }, [open]);
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 hover:bg-surface-2" aria-expanded={open} aria-label="Account menu">
        <Avatar user={user} size={30} /><span className="hidden max-w-32 truncate text-sm font-medium sm:block">{user?.name}</span><ChevronDown size={14} className="text-muted" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-56 rounded-lg border border-line bg-surface p-1 shadow-xl">
          <div className="border-b border-line px-3 py-2"><p className="truncate text-sm font-medium">{user?.name}</p><p className="truncate text-[12px] text-muted">{user?.email}</p></div>
          <Link to="/settings" className="block rounded px-3 py-2 text-sm hover:bg-surface-2">Account settings</Link>
          <Link to="/billing" className="block rounded px-3 py-2 text-sm hover:bg-surface-2">Billing</Link>
          <button onClick={async () => { await logout(); navigate('/login'); }} className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-danger hover:bg-surface-2"><LogOut size={15} />Sign out</button>
        </div>
      )}
    </div>
  );
}

function VerifyBanner() {
  const { user } = useAuth();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  if (!user || user.emailVerified) return null;
  const resend = async () => {
    setSending(true);
    try { await api.post('/auth/resend-verification'); toast.success(`Verification email sent to ${user.email}`); } catch (e) { toast.error(errorMessage(e)); } finally { setSending(false); }
  };
  return (
    <div className="border-b border-line bg-marigold-soft px-4 py-2 text-[13px] text-marigold-ink sm:px-8">
      Verify {user.email} to invite teammates, join workspaces and subscribe. <button onClick={resend} disabled={sending} className="font-semibold underline">{sending ? 'Sending…' : 'Resend email'}</button>
    </div>
  );
}

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const { theme, toggle } = useTheme();
  const location = useLocation();
  useEffect(() => setMobileOpen(false), [location.pathname]);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-line bg-canvas lg:block"><Sidebar onCreate={() => setCreating(true)} /></aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)}>
          <aside className="h-full w-72 bg-canvas shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end px-3 pt-3"><IconButton label="Close menu" icon={X} onClick={() => setMobileOpen(false)} /></div>
            <Sidebar onNavigate={() => setMobileOpen(false)} onCreate={() => { setMobileOpen(false); setCreating(true); }} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-canvas/90 px-4 backdrop-blur sm:px-8">
          <IconButton label="Open menu" icon={Menu} onClick={() => setMobileOpen(true)} className="lg:hidden" />
          <div className="flex-1" />
          <IconButton label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} icon={theme === 'dark' ? Sun : Moon} onClick={toggle} />
          <NotificationBell />
          <UserMenu />
        </header>
        <VerifyBanner />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-8 sm:py-8"><Outlet /></main>
      </div>
      <CreateWorkspaceModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
