'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ErrorText, Field } from '@/components/ui';
import { api, money } from '@/lib/api';

type Line = { product: any; qty: number; unitCost: number };

export default function NewPurchase() {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [status, setStatus] = useState('received');
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [orderDiscount, setOrderDiscount] = useState('');
  const [shipping, setShipping] = useState('');
  const [paid, setPaid] = useState('');
  const [method, setMethod] = useState('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/suppliers?all=1').then((s) => {
      setSuppliers(s.data);
      if (s.data.length === 1) setSupplierId(String(s.data[0].id)); // single supplier: pre-selected
    }).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!search.trim()) { setResults([]); return; }
    const t = setTimeout(() => api(`/products?limit=8&search=${encodeURIComponent(search)}`).then((r) => setResults(r.data)), 250);
    return () => clearTimeout(t);
  }, [search]);

  const total = useMemo(
    () => lines.reduce((a, l) => a + l.qty * l.unitCost, 0) - Number(orderDiscount || 0) + Number(shipping || 0),
    [lines, orderDiscount, shipping],
  );

  const addLine = (p: any) => {
    setLines((l) => (l.some((x) => x.product.id === p.id) ? l : [...l, { product: p, qty: 1, unitCost: p.cost }]));
    setSearch(''); setResults([]);
  };
  const patch = (id: number, v: Partial<Line>) => setLines((l) => l.map((x) => (x.product.id === id ? { ...x, ...v } : x)));

  const submit = async () => {
    setError(''); setBusy(true);
    try {
      await api('/purchases', {
        method: 'POST',
        body: {
          supplierId: supplierId ? +supplierId : null, status,
          orderDiscount: Number(orderDiscount || 0), shippingCost: Number(shipping || 0), note,
          items: lines.map((l) => ({ productId: l.product.id, qty: l.qty, unitCost: l.unitCost })),
          payment: Number(paid) > 0 ? { amount: Number(paid), method } : undefined,
        },
      });
      router.push('/purchases');
    } catch (e: any) { setError(e.message); setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">New purchase</h1>
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Supplier">
          <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">— none —</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="received">Received (adds stock now)</option><option value="ordered">Ordered</option><option value="pending">Pending</option>
          </select>
        </Field>
      </div>

      <div className="card p-5">
        <div className="relative mb-3">
          <input className="input" placeholder="Search a product by name or code to add…" value={search} onChange={(e) => setSearch(e.target.value)} />
          {!!results.length && (
            <div className="absolute z-10 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg">
              {results.map((p) => (
                <button key={p.id} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => addLine(p)}>
                  {p.name} <span className="text-slate-400">({p.code}) · {p.unit?.unitName}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <table className="w-full text-sm">
          <thead><tr><th className="th">Product</th><th className="th w-28">Qty</th><th className="th w-32">Cost / unit</th><th className="th w-28 text-right">Line total</th><th /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {lines.map((l) => (
              <tr key={l.product.id}>
                <td className="td">{l.product.name} <span className="text-xs text-slate-400">({l.product.unit?.unitCode})</span></td>
                <td className="td"><input type="number" min={0} step="any" className="input" value={l.qty} onChange={(e) => patch(l.product.id, { qty: Number(e.target.value) })} /></td>
                <td className="td"><input type="number" step="any" className="input" value={l.unitCost} onChange={(e) => patch(l.product.id, { unitCost: Number(e.target.value) })} /></td>
                <td className="td text-right">{money(l.qty * l.unitCost)}</td>
                <td className="td text-right"><button className="text-red-500" onClick={() => setLines((x) => x.filter((y) => y.product.id !== l.product.id))}>×</button></td>
              </tr>
            ))}
            {!lines.length && <tr><td colSpan={5} className="td py-8 text-center text-slate-400">No products added</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card grid gap-4 p-5 sm:grid-cols-4">
        <Field label="Discount"><input className="input" type="number" value={orderDiscount} onChange={(e) => setOrderDiscount(e.target.value)} /></Field>
        <Field label="Shipping"><input className="input" type="number" value={shipping} onChange={(e) => setShipping(e.target.value)} /></Field>
        <Field label="Paid now"><input className="input" type="number" value={paid} onChange={(e) => setPaid(e.target.value)} /></Field>
        <Field label="Payment method">
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="cash">Cash</option><option value="whish">Whish</option>
          </select>
        </Field>
        <div className="sm:col-span-4"><Field label="Note"><textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
      </div>

      <ErrorText msg={error} />
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">Total: {money(total)}</div>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => router.push('/purchases')}>Cancel</button>
          <button className="btn-primary" disabled={!lines.length || busy} onClick={submit}>{busy ? 'Saving…' : 'Save purchase'}</button>
        </div>
      </div>
    </div>
  );
}
