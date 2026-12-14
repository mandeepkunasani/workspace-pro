import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { errorMessage } from '../../lib/api';
import { Button, Input } from '../../components/ui';
import GoogleButton from '../../components/GoogleButton';
import AuthShell from './AuthShell';

export default function Login() {
  const { login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const next = params.get('next');
  const go = () => navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard', { replace: true });

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try { await login(form); go(); } catch (err) { setError(errorMessage(err)); setLoading(false); }
  };

  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Pick up where your team left off."
      footer={<>New to WorkSpace Pro? <Link to={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-lagoon hover:underline">Create an account</Link></>}>
      <GoogleButton onSuccess={go} />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <div>
          <Input label="Password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <Link to="/forgot-password" className="mt-1.5 inline-block text-[13px] text-muted hover:text-ink">Forgot password?</Link>
        </div>
        {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        <Button type="submit" loading={loading} className="w-full" size="lg">Sign in</Button>
      </form>
    </AuthShell>
  );
}
