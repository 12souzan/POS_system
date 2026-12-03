'use client';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

export type Settings = { companyName: string; phone?: string; email?: string; address?: string; logo?: string };
const Ctx = createContext<{ settings: Settings; reload: () => void }>({ settings: { companyName: 'POS System' }, reload: () => {} });
export const useSettings = () => useContext(Ctx);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>({ companyName: 'POS System' });
  const reload = useCallback(() => { api('/settings').then(setSettings).catch(() => {}); }, []);
  useEffect(() => { reload(); }, [reload]);
  return <Ctx.Provider value={{ settings, reload }}>{children}</Ctx.Provider>;
}
