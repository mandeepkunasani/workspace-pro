import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || '/api';

let accessToken = null;
let onSessionExpired = () => {};
export const setAccessToken = (t) => { accessToken = t; };
export const getAccessToken = () => accessToken;
export const setSessionExpiredHandler = (fn) => { onSessionExpired = fn; };

const api = axios.create({ baseURL: API_URL, withCredentials: true, timeout: 20000 });

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// One shared refresh in flight; every 401 waits on it, then retries once.
let refreshing = null;
export const refreshSession = () => {
  refreshing ||= axios.post(`${API_URL}/auth/refresh`, {}, { withCredentials: true })
    .then((r) => { setAccessToken(r.data.accessToken); return r.data; })
    .finally(() => { refreshing = null; });
  return refreshing;
};

api.interceptors.response.use(undefined, async (error) => {
  const { config, response } = error;
  const code = response?.data?.error?.code;
  if (response?.status === 401 && code === 'TOKEN_INVALID' && !config._retried) {
    config._retried = true;
    try {
      await refreshSession();
      return api(config);
    } catch {
      setAccessToken(null);
      onSessionExpired();
    }
  }
  if (response?.status === 403 && code === 'ACCOUNT_BLOCKED') onSessionExpired('blocked');
  return Promise.reject(error);
});

export const errorMessage = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.error?.message || (err?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Check your connection.' : err?.message) || fallback;
export const errorCode = (err) => err?.response?.data?.error?.code;

// Authenticated file download (attachments, invoices, CSV reports)
export const downloadFile = async (url, fallbackName) => {
  const res = await api.get(url, { responseType: 'blob' });
  const disposition = res.headers['content-disposition'] || '';
  const name = decodeURIComponent((disposition.match(/filename\*?="?(?:UTF-8'')?([^";]+)/i) || [])[1] || fallbackName);
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
};

export default api;
