'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, money } from '@/lib/api';
import IconBtn from './IconBtn';
import { Icon } from './icons';
import { ErrorText, Field } from './ui';
import ResponsiveTable from './ResponsiveTable';

type Line = { description: string; qty: number; unitPrice: number };
const DEFAULTS = {
  title: 'SOLAR POWER SYSTEM – COMMERCIAL QUOTATION',
  subtitle: 'Professional supply proposal for a solar energy system.',
  intro: 'Electra Lighting & Electrics — With more than 32 years of experience, we provide comprehensive electrical solutions, including supply, installation, maintenance, and technical support for residential, commercial, and industrial projects.',
  companyName: 'Electra Lighting & Electrics', tel: '+961 3 054 335', email: 'electralebanon@gmail.com',
  thanks: 'Thank you for considering Electra Lighting & Electrics for your solar and electrical requirements.',
  customerName: '', date: new Date().toLocaleDateString('en-CA'),
};

/** Create / edit a proposal: header texts + product lines (pick from products or type any description). */
export default function ProposalForm({ id }: { id?: string }) {
  const router = useRouter();
  const [form, setForm] = useState<any>(DEFAULTS);
  const [lines, setLines] = useState<Line[]>([{ description: '', qty: 1, unitPrice: 0 }]);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    api(`/proposals/${id}`).then((p) => { setForm({ ...DEFAULTS, ...p, date: p.date ?? '' }); setLines(p.items?.length ? p.items : [{ description: '', qty: 1, unitPrice: 0 }]); }).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => {
    if (!search.trim()) { setResults([]); return; }
    const t = setTimeout(() => api(`/products?limit=8&search=${encodeURIComponent(search)}`).then((r) => setResults(r.data)), 250);
    return () => clearTimeout(t);
  }, [search]);

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const patch = (i: number, v: Partial<Line>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const total = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0);
  const addProduct = (p: any) => {
    setLines((l) => [...l.filter((x) => x.description.trim()), { description: p.name, qty: 1, unitPrice: p.price }]);
    setSearch(''); setResults([]);
  };

  const save = async () => {
    setBusy(true); setError('');
    try {
      const body = { title: form.title, subtitle: form.subtitle, intro: form.intro, customerName: form.customerName, date: form.date || null,
        companyName: form.companyName, tel: form.tel, email: form.email, thanks: form.thanks, items: lines };
      const saved = await api(id ? `/proposals/${id}` : '/proposals', { method: id ? 'PATCH' : 'POST', body });
      router.push(`/proposals/${saved.id}`);
    } catch (e: any) { setError(e.message); setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">{id ? 'Edit proposal' : 'New proposal'}</h1>
      <div className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <div className="sm:col-span-2"><Field label="Title"><input className="input" value={form.title} onChange={(e) => set('title', e.target.value)} /></Field></div>
        <div className="sm:col-span-2"><Field label="Subtitle"><input className="input" value={form.subtitle ?? ''} onChange={(e) => set('subtitle', e.target.value)} /></Field></div>
        <Field label="Customer / project name (optional)"><input className="input" value={form.customerName ?? ''} onChange={(e) => set('customerName', e.target.value)} /></Field>
        <Field label="Date"><input type="date" className="input" value={form.date ?? ''} onChange={(e) => set('date', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Introduction paragraph"><textarea className="input" rows={3} value={form.intro ?? ''} onChange={(e) => set('intro', e.target.value)} /></Field></div>
        <Field label="Company name"><input className="input" value={form.companyName ?? ''} onChange={(e) => set('companyName', e.target.value)} /></Field>
        <Field label="Phone"><input className="input" value={form.tel ?? ''} onChange={(e) => set('tel', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Email"><input className="input" value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Field></div>
      </div>

      <div className="card p-4 sm:p-5">
        <div className="relative mb-3">
          <input className="input" placeholder="Add a product from your catalogue (name or code)…" value={search} onChange={(e) => setSearch(e.target.value)} />
          {!!results.length && (
            <div className="absolute z-10 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg">
              {results.map((p) => <button key={p.id} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => addProduct(p)}>{p.name} <span className="text-slate-400">— {money(p.price)}</span></button>)}
            </div>
          )}
        </div>
        <ResponsiveTable
          rows={lines}
          rowKey={(_l, i) => i}
          wrapClassName=""
          headClassName=""
          empty="No lines yet"
          columns={[
            { key: 'n', header: '#', className: 'w-8', card: 'hidden', cell: (_l, i) => i + 1 },
            { key: 'desc', header: 'Description', card: 'full', cardLabel: '', cell: (l, i) => <input className="input" value={l.description} onChange={(e) => patch(i, { description: e.target.value })} placeholder="Description" /> },
            { key: 'qty', header: 'Qty', className: 'w-20', cell: (l, i) => <input type="number" inputMode="decimal" step="any" className="input" value={l.qty} onChange={(e) => patch(i, { qty: Number(e.target.value) })} /> },
            { key: 'price', header: 'Unit price', className: 'w-32', cell: (l, i) => <input type="number" inputMode="decimal" step="any" className="input" value={l.unitPrice} onChange={(e) => patch(i, { unitPrice: Number(e.target.value) })} /> },
            { key: 'total', header: 'Total', align: 'right', className: 'w-28', card: 'full', cell: (l) => money(l.qty * l.unitPrice), cardCell: (l) => <div className="text-right font-semibold">{money(l.qty * l.unitPrice)}</div> },
          ]}
          actions={(_l, i) => <IconBtn icon="trash" label="Remove line" tone="red" onClick={() => setLines((x) => x.filter((_, j) => j !== i))} />}
        />
        <button className="btn-ghost mt-3" onClick={() => setLines((l) => [...l, { description: '', qty: 1, unitPrice: 0 }])}><Icon name="plus" className="h-4 w-4" /> Add line</button>
        <div className="mt-3 text-right text-lg font-semibold">Grand total: {money(total)}</div>
      </div>

      <div className="card p-5"><Field label="Closing text (under the table)"><textarea className="input" rows={2} value={form.thanks ?? ''} onChange={(e) => set('thanks', e.target.value)} /></Field></div>
      <ErrorText msg={error} />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <button className="btn-ghost" onClick={() => router.push('/proposals')}>Cancel</button>
        <button className="btn-primary" disabled={busy || !form.title?.trim()} onClick={save}>{busy ? 'Saving…' : 'Save proposal'}</button>
      </div>
    </div>
  );
}
