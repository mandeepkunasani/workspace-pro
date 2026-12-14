import { useCallback, useEffect, useRef, useState } from 'react';
import api, { errorMessage } from './api';

// Fetch a GET endpoint with loading/error state. Pass null to skip.
export default function useApi(url, { params } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(url));
  const [error, setError] = useState(null);
  const key = url ? `${url}?${JSON.stringify(params || {})}` : null;
  const latest = useRef(key);

  const load = useCallback(async ({ silent } = {}) => {
    if (!url) return;
    latest.current = key;
    if (!silent) setLoading(true);
    try {
      const res = await api.get(url, { params });
      if (latest.current === key) { setData(res.data); setError(null); }
    } catch (e) {
      if (latest.current === key) setError({ message: errorMessage(e), status: e?.response?.status, code: e?.response?.data?.error?.code });
    } finally {
      if (latest.current === key) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => { load(); }, [load]);
  return { data, setData, loading, error, reload: load };
}
