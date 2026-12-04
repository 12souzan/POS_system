'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import BackgroundIcons from '@/components/BackgroundIcons';
import { Icon } from '@/components/icons';
import Logo from '@/components/Logo';
import Sidebar from '@/components/Sidebar';
import { useAuth } from '@/lib/auth';
import { useSettings } from '@/lib/settings';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { settings } = useSettings();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!loading && !user) router.replace('/login'); }, [loading, user, router]);
  if (loading || !user) return <div className="p-10 text-slate-400">Loading…</div>;

  return (
    <div className="flex h-screen supports-[height:100dvh]:h-dvh">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden print:hidden">
          <button onClick={() => setOpen(true)} aria-label="Menu"><Icon name="menu" className="h-6 w-6" /></button>
          <Logo size={32} />
          <span className="font-semibold">{settings.companyName}</span>
        </header>
        <main className="relative flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="print:hidden"><BackgroundIcons /></div>
          <div className="relative">{children}</div>
        </main>
      </div>
    </div>
  );
}
