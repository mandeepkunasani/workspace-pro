import { Link, Outlet } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Button, IconButton, Logo } from '../../components/ui';

export default function PublicLayout() {
  const { status } = useAuth();
  const { theme, toggle } = useTheme();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link to="/"><Logo /></Link>
        <nav className="hidden gap-5 text-sm text-ink-2 sm:flex"><Link to="/pricing" className="hover:text-ink">Pricing</Link></nav>
        <div className="flex-1" />
        <IconButton label="Toggle theme" icon={theme === 'dark' ? Sun : Moon} onClick={toggle} />
        {status === 'authenticated' ? <Link to="/dashboard"><Button size="sm">Open dashboard</Button></Link> : (
          <><Link to="/login" className="text-sm font-medium text-ink-2 hover:text-ink">Sign in</Link><Link to="/signup"><Button size="sm">Start free</Button></Link></>
        )}
      </header>
      <Outlet />
      <footer className="mt-24 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-[13px] text-muted sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} WorkSpace Pro</span>
          <span>Payments secured by Razorpay. Prices in INR, inclusive of taxes.</span>
        </div>
      </footer>
    </div>
  );
}
