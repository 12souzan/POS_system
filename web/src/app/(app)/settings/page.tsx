'use client';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import Logo from '@/components/Logo';
import { ErrorText, Field } from '@/components/ui';
import { api } from '@/lib/api';
import { useSettings } from '@/lib/settings';

/** Shrinks the picked image to max 400px so it stays small in the database. */
async function fileToLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const scale = Math.min(1, 400 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL('image/png');
}

export default function SettingsPage() {
  const { settings, reload } = useSettings();
  const [form, setForm] = useState<any>({ companyName: '', phone: '', email: '', address: '', logo: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setForm({ companyName: settings.companyName ?? '', phone: settings.phone ?? '', email: settings.email ?? '', address: settings.address ?? '', logo: settings.logo ?? '' }); }, [settings]);

  const pickLogo = async (f?: File | null) => {
    if (!f) return;
    try { setForm({ ...form, logo: await fileToLogo(f) }); } catch { setError('Could not read that image'); }
  };
  const save = async () => {
    setBusy(true); setError(''); setMsg('');
    try { await api('/settings', { method: 'PUT', body: form }); reload(); setMsg('Saved ✓'); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">Shop settings & logo</h1>
      <div className="card space-y-5 p-6">
        <div className="flex items-center gap-5">
          <div className="flex h-24 w-40 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-2">
            {form.logo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={form.logo} alt="logo" className="max-h-full max-w-full object-contain" />
              : <Logo size={56} />}
          </div>
          <div className="space-y-2">
            <label className="btn-ghost cursor-pointer">
              <Icon name="upload" className="h-4 w-4" /> Upload logo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => pickLogo(e.target.files?.[0])} />
            </label>
            {form.logo && <button className="block text-sm text-red-600 hover:underline" onClick={() => setForm({ ...form, logo: '' })}>Remove logo</button>}
            <p className="text-xs text-slate-400">Shown in the menu, on the login page, receipts and invoices.</p>
          </div>
        </div>
        <Field label="Shop name"><input className="input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone"><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email"><input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        </div>
        <Field label="Address (printed on invoices)"><textarea className="input" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        <ErrorText msg={error} />
        <div className="flex items-center justify-end gap-3">
          {msg && <span className="text-sm text-emerald-600">{msg}</span>}
          <button className="btn-primary" disabled={busy || !form.companyName.trim()} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}
