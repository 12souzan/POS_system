'use client';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, getToken } from './api';

type User = { id: number; name: string; email: string; roleName?: string; permissions: string[] };
type Ctx = { user: User | null; loading: boolean; login: (e: string, p: string) => Promise<void>; logout: () => void; can: (perm: string) => boolean };

const AuthContext = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    if (!getToken()) { setLoading(false); return; }
    api<User>('/auth/me').then(setUser).catch(() => localStorage.removeItem('token')).finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const r = await api<{ accessToken: string; user: User }>('/auth/login', { method: 'POST', body: { email, password } });
    localStorage.setItem('token', r.accessToken);
    setUser(r.user);
    router.push('/dashboard');
  };
  const logout = () => { localStorage.removeItem('token'); setUser(null); router.push('/login'); };
  const can = (perm: string) => !!user && (user.permissions.includes('*') || user.permissions.includes(perm));

  return <AuthContext.Provider value={{ user, loading, login, logout, can }}>{children}</AuthContext.Provider>;
}
