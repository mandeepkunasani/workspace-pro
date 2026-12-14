import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Logo, Spinner } from '../ui';

function Splash() {
  return <div className="grid min-h-screen place-items-center"><div className="flex flex-col items-center gap-4"><Logo withText={false} /><Spinner /></div></div>;
}

export function RequireAuth({ children }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Splash />;
  if (status === 'anonymous') return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return children;
}

export function RequireAdmin({ children }) {
  const { status, user } = useAuth();
  if (status === 'loading') return <Splash />;
  if (status === 'anonymous') return <Navigate to="/login?next=/admin" replace />;
  if (user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  return children;
}

export function GuestOnly({ children }) {
  const { status } = useAuth();
  const next = new URLSearchParams(useLocation().search).get('next');
  if (status === 'loading') return <Splash />;
  if (status === 'authenticated') return <Navigate to={next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'} replace />;
  return children;
}
