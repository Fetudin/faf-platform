import { useEffect, useState } from 'react';
import api, { errMsg } from './api';

export function useApi(url, params) {
  const key = url ? url + JSON.stringify(params || {}) : '';
  const [state, setState] = useState({ data: null, meta: null, loading: !!url, error: '' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!url) return undefined;
    let off = false;
    setState((s) => ({ ...s, loading: true, error: '' }));
    api.get(url, { params })
      .then((r) => { if (!off) setState({ data: r.data.data, meta: r.data.meta || null, loading: false, error: '' }); })
      .catch((e) => { if (!off) setState({ data: null, meta: null, loading: false, error: errMsg(e) }); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}