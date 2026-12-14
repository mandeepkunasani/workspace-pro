import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errorMessage } from '../lib/api';

let scriptPromise;
const loadGis = () => {
  scriptPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true; s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
  return scriptPromise;
};

// Renders Google's own sign-in button; hidden when the server has no GOOGLE_CLIENT_ID.
export default function GoogleButton({ onSuccess }) {
  const { config, googleLogin } = useAuth();
  const ref = useRef(null);
  const toast = useToast();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!config.googleClientId) return;
    loadGis().then(() => {
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: async ({ credential }) => {
          try { await googleLogin(credential); onSuccess?.(); } catch (e) { toast.error(errorMessage(e)); }
        },
      });
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', width: 400, text: 'continue_with', shape: 'rectangular' });
    }).catch(() => setFailed(true));
  }, [config.googleClientId, googleLogin, onSuccess, toast]);

  if (!config.googleClientId || failed) return null;
  return (
    <>
      <div ref={ref} className="flex min-h-10 justify-center [&>div]:!w-full" />
      <div className="my-6 flex items-center gap-3 text-[13px] text-muted"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
    </>
  );
}
