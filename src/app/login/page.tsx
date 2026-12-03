'use client';
import { useState } from 'react';
import BackgroundIcons from '@/components/BackgroundIcons';
import { Icon } from '@/components/icons';
import Logo from '@/components/Logo';
import { ErrorText, Field } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useSettings } from '@/lib/settings';

export default function LoginPage() {
  const { login } = useAuth();
  const { settings } = useSettings();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await login(email, password); } catch (err: any) { setError(err.message); setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-12 text-white lg:flex">
        <BackgroundIcons className="text-white opacity-[0.07]" />
        <div className="relative flex items-center gap-3">
          <Logo size={72} card />
          <span className="text-xl font-semibold">{settings.companyName}</span>
        </div>
        <div className="relative">
          <Icon name="zap" className="mb-4 h-10 w-10 text-amber-300" />
          <h2 className="text-3xl font-bold leading-tight">Lighting, cables &amp; electrical supplies —<br />sales and stock in one place.</h2>
          <p className="mt-3 max-w-md text-slate-300">Sell by piece or by metre, print invoices for every customer and keep track of what is paid and what is still due.</p>
        </div>
        <div className="relative text-xs text-slate-400">© {new Date().getFullYear()} {settings.companyName}</div>
      </div>

      <div className="relative flex items-center justify-center p-6">
        <div className="lg:hidden"><BackgroundIcons /></div>
        <form onSubmit={submit} className="card relative w-full max-w-sm space-y-4 p-8">
          <div className="flex justify-center lg:hidden"><Logo size={72} /></div>
          <h1 className="text-center text-2xl font-bold">Welcome back</h1>
          <p className="text-center text-sm text-slate-500">Sign in to continue</p>
          <Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password"><input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <ErrorText msg={error} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  );
}
