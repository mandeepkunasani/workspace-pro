import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { BarChart3, Users, Repeat, Receipt, Tags, Building2, History, FileDown, ArrowLeft, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { IconButton, Logo, cx } from '../../components/ui';

const NAV = [
  ['/admin', 'Overview', BarChart3, true], ['/admin/users', 'Users', Users], ['/admin/subscriptions', 'Subscriptions', Repeat],
  ['/admin/transactions', 'Transactions', Receipt], ['/admin/plans', 'Pricing plans', Tags], ['/admin/workspaces', 'Workspaces', Building2],
  ['/admin/activity', 'Activity', History], ['/admin/reports', 'Reports', FileDown],
];

function Nav({ onNavigate }) {
  return (
    <nav className="flex h-full flex-col gap-6 px-3 py-4" aria-label="Admin">
      <div className="px-2"><Logo /><p className="mt-1 pl-9 text-[12px] font-medium text-marigold">Admin panel</p></div>
      <div className="space-y-0.5">
        {NAV.map(([to, label, Icon, end]) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate} className={({ isActive }) => cx('flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm', isActive ? 'bg-white/10 font-medium text-white' : 'text-white/70 hover:bg-white/5 hover:text-white')}>
            <Icon size={17} />{label}
          </NavLink>
        ))}
      </div>
      <Link to="/dashboard" className="mt-auto flex items-center gap-2 px-2.5 text-sm text-white/70 hover:text-white"><ArrowLeft size={16} />Back to app</Link>
    </nav>
  );
}

export default function AdminLayout() {
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-screen">
      {/* The admin sidebar is always dark so it is never mistaken for the customer app */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 bg-[#1b2230] text-white lg:block [&_.text-ink]:text-white [&_.fill-canvas]:fill-[#1b2230]"><Nav /></aside>
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)}><aside className="h-full w-64 bg-[#1b2230] text-white [&_.text-ink]:text-white" onClick={(e) => e.stopPropagation()}><div className="flex justify-end p-2"><IconButton label="Close" icon={X} onClick={() => setOpen(false)} className="text-white" /></div><Nav onNavigate={() => setOpen(false)} /></aside></div>}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-canvas/90 px-4 backdrop-blur sm:px-8">
          <IconButton label="Open menu" icon={Menu} onClick={() => setOpen(true)} className="lg:hidden" />
          <div className="flex-1" />
          <IconButton label="Toggle theme" icon={theme === 'dark' ? Sun : Moon} onClick={toggle} />
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8 sm:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
