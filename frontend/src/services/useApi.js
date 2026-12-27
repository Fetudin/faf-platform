import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from './api';

// Public pages only: keep answers in memory so going back to a page is instant.
const FRESH = 60000;
const cache = new Map();   // key -> { data, meta, at }
const pending = new Map(); // key -> promise, so one request is shared
const keyOf = (url, params) => (url ? url + JSON.stringify(params || {}) : '');

export function load(url, params, force) {
  const key = keyOf(url, params);
  const hit = cache.get(key);
  if (!force && hit && Date.now() - hit.at < FRESH) return Promise.resolve(hit);
  if (!pending.has(key)) {
    pending.set(key, api.get(url, { params })
      .then((r) => { const v = { data: r.data.data, meta: r.data.meta || null, at: Date.now() }; cache.set(key, v); return v; })
      .finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

export function useApi(url, params) {
  const key = keyOf(url, params);
  const [state, setState] = useState({ key: '', error: '' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!url) return undefined;
    let off = false;
    load(url, params, tick > 0)
      .then(() => { if (!off) setState({ key, error: '', at: Date.now() }); })
      .catch((e) => { if (!off) setState({ key, error: errMsg(e) }); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  const hit = cache.get(key);
  const error = !hit && state.key === key ? state.error : '';
  const reload = useCallback(() => { setState({ key: '', error: '' }); setTick((t) => t + 1); }, []);
  return { data: hit ? hit.data : null, meta: hit ? hit.meta : null, loading: !!url && !hit && !error, error, reload };
}
