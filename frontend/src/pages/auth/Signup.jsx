import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { errorMessage } from '../../lib/api';
import { Button, Input } from '../../components/ui';
import GoogleButton from '../../components/GoogleButton';
import AuthShell from './AuthShell';

export const passwordIssues = (pw) => [
  pw.length < 8 && 'at least 8 characters', !/[a-z]/.test(pw) && 'a lowercase letter', !/[A-Z]/.test(pw) && 'an uppercase letter', !/[0-9]/.test(pw) && 'a number',
].filter(Boolean);

export default function Signup() {
  const { signup } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const next = params.get('next');
  const issues = passwordIssues(form.password);
  const go = () => navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard', { replace: true });

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (issues.length) return;
    setError(''); setLoading(true);
    try { await signup(form); go(); } catch (err) { setError(errorMessage(err)); setLoading(false); }
  };

  return (
    <AuthShell title="Create your account" subtitle="Free plan includes a workspace, three projects and three teammates."
      footer={<>Already have an account? <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-lagoon hover:underline">Sign in</Link></>}>
      <GoogleButton onSuccess={go} />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Full name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Work email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input label="Password" type="password" autoComplete="new-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={touched && issues.length ? `Password needs ${issues.join(', ')}.` : null} hint="8+ characters with upper- and lowercase letters and a number." />
        {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        <Button type="submit" loading={loading} className="w-full" size="lg">Create account</Button>
      </form>
    </AuthShell>
  );
}
