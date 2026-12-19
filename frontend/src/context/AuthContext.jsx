import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_KEY } from '../services/api';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem(TOKEN_KEY));

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    api
      .get('/auth/me')
      .then((r) => setUser(r.data.data))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    window.addEventListener('auth:logout', logout);
    return () => window.removeEventListener('auth:logout', logout);
  }, [logout]);

  const login = async (email, password, otp) => {
    const r = await api.post('/auth/login', { email, password, ...(otp ? { otp } : {}) });
    localStorage.setItem(TOKEN_KEY, r.data.data.token);
    setUser(r.data.data.user);
    return r.data.data.user;
  };

  const refresh = async () => {
    const r = await api.get('/auth/me');
    setUser(r.data.data);
    return r.data.data;
  };

  const permSet = useMemo(() => new Set((user && user.permissions) || []), [user]);
  const has = useCallback(
    (module, action = 'VIEW') => !!user && (user.isSuperAdmin || permSet.has(`${module}:${action}`)),
    [user, permSet]
  );

  const value = useMemo(() => ({ user, loading, login, logout, refresh, has }), [user, loading, logout, has]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);