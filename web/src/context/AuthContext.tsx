import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, getToken, LOGOUT_EVENT, setToken } from '../api/client';
import type { Business, User } from '../api/types';

interface AuthState {
  user: User | null;
  business: Business | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  setBusiness: (b: Business) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState>(null as unknown as AuthState);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [business, setBusinessState] = useState<Business | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setBusinessState(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<{ user: User; business: Business }>('/auth/me');
      setUser(res.user);
      setBusinessState(res.business);
    } catch {
      setToken(null);
      setUser(null);
      setBusinessState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onUnauthorized = () => {
      setUser(null);
      setBusinessState(null);
    };
    window.addEventListener(LOGOUT_EVENT, onUnauthorized);
    return () => window.removeEventListener(LOGOUT_EVENT, onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<{ token: string; user: User }>('/auth/login', { email, password });
    setToken(res.token);
    await refresh();
  }, [refresh]);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const res = await api.post<{ token: string; user: User }>('/auth/register', { name, email, password });
    setToken(res.token);
    await refresh();
  }, [refresh]);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setBusinessState(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      business,
      loading,
      login,
      register,
      logout,
      setBusiness: setBusinessState,
      refresh,
    }),
    [user, business, loading, login, register, logout, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
