import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, Input, Spinner } from '../../components/ui';
import AuthShell from './AuthShell';
import { passwordIssues } from './Signup';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setLoading(true); setError('');
    try { await api.post('/auth/forgot-password', { email }); setSent(true); } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a link to choose a new one." footer={<Link to="/login" className="text-lagoon hover:underline">Back to sign in</Link>}>
      {sent ? (
        <div className="rounded-lg border border-line bg-surface p-5 text-sm">If an account exists for <b>{email}</b>, a reset link is on its way. The link expires in one hour.</div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <Button type="submit" loading={loading} className="w-full" size="lg">Send reset link</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const navigate = useNavigate();
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const issues = passwordIssues(pw);
  const submit = async (e) => {
    e.preventDefault();
    if (issues.length) return setError(`Password needs ${issues.join(', ')}.`);
    if (pw !== confirm) return setError('The passwords don\'t match.');
    setLoading(true); setError('');
    try {
      await api.post('/auth/reset-password', { token, password: pw });
      toast.success('Password updated. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) { setError(errorMessage(err)); setLoading(false); }
  };
  if (!token) return <AuthShell title="Link incomplete" subtitle="Open the reset link from your email again." footer={<Link to="/forgot-password" className="text-lagoon hover:underline">Request a new link</Link>} />;
  return (
    <AuthShell title="Choose a new password" subtitle="You'll be signed out on all other devices.">
      <form onSubmit={submit} className="space-y-4">
        <Input label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="8+ characters with upper- and lowercase letters and a number." />
        <Input label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <Button type="submit" loading={loading} className="w-full" size="lg">Update password</Button>
      </form>
    </AuthShell>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const { status, reload } = useAuth();
  const [state, setState] = useState({ phase: 'loading' });
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const token = params.get('token');
    if (!token) { setState({ phase: 'error', message: 'This verification link is incomplete.' }); return; }
    api.post('/auth/verify-email', { token })
      .then(() => { setState({ phase: 'done' }); if (status === 'authenticated') reload().catch(() => {}); })
      .catch((e) => setState({ phase: 'error', message: errorMessage(e) }));
  }, [params, status, reload]);
  return (
    <AuthShell title="Email verification">
      {state.phase === 'loading' && <div className="flex items-center gap-3 text-muted"><Spinner />Verifying your email…</div>}
      {state.phase === 'done' && <div className="space-y-5"><p className="flex items-center gap-2 text-lagoon"><CheckCircle2 size={20} />Your email is verified.</p><Link to="/dashboard"><Button>Go to dashboard</Button></Link></div>}
      {state.phase === 'error' && <div className="space-y-5"><p className="flex items-center gap-2 text-danger"><XCircle size={20} />{state.message}</p><p className="text-sm text-muted">Sign in and use “Resend email” in the banner to get a fresh link.</p><Link to="/login"><Button variant="secondary">Sign in</Button></Link></div>}
    </AuthShell>
  );
}
