import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { refreshSession, setAccessToken, setSessionExpiredHandler } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous
  const [config, setConfig] = useState({ googleClientId: null, paymentsEnabled: false });

  const applySession = useCallback((data) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
    setStatus('authenticated');
    return data.user;
  }, []);

  const clear = useCallback(() => { setAccessToken(null); setUser(null); setStatus('anonymous'); }, []);

  useEffect(() => {
    setSessionExpiredHandler(clear);
    api.get('/config').then((r) => setConfig(r.data)).catch(() => {});
    refreshSession().then(applySession).catch(clear);
  }, [applySession, clear]);

  const value = useMemo(() => ({
    user, status, config,
    login: async (body) => applySession((await api.post('/auth/login', body)).data),
    signup: async (body) => applySession((await api.post('/auth/signup', body)).data),
    googleLogin: async (credential) => applySession((await api.post('/auth/google', { credential })).data),
    logout: async () => { try { await api.post('/auth/logout'); } finally { clear(); } },
    reload: async () => { const r = await api.get('/auth/me'); setUser(r.data.user); return r.data.user; },
    setUser,
  }), [user, status, config, applySession, clear]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
