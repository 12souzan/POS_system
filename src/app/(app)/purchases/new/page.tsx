'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import ResponsiveTable from '@/components/ResponsiveTable';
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
      <div className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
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

      <div className="card p-4 sm:p-5">
        <div className="relative mb-3">
          <input type="search" className="input" placeholder="Search a product by name or code to add…" value={search} onChange={(e) => setSearch(e.target.value)} />
          {!!results.length && (
            <div className="absolute z-10 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg">
              {results.map((p) => (
                <button key={p.id} className="block w-full px-3 py-3 text-left text-sm hover:bg-slate-50 sm:py-2" onClick={() => addLine(p)}>
                  {p.name} <span className="text-slate-400">({p.code}) · {p.unit?.unitName}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <ResponsiveTable
          rows={lines}
          rowKey={(l) => l.product.id}
          wrapClassName=""
          headClassName=""
          empty="No products added"
          columns={[
            { key: 'product', header: 'Product', cell: (l) => <>{l.product.name} <span className="text-xs font-normal text-slate-400">({l.product.unit?.unitCode})</span></> },
            { key: 'qty', header: 'Qty', className: 'w-28', cell: (l) => <input type="number" inputMode="decimal" min={0} step="any" className="input" value={l.qty} onChange={(e) => patch(l.product.id, { qty: Number(e.target.value) })} /> },
            { key: 'cost', header: 'Cost / unit', className: 'w-32', cell: (l) => <input type="number" inputMode="decimal" step="any" className="input" value={l.unitCost} onChange={(e) => patch(l.product.id, { unitCost: Number(e.target.value) })} /> },
            { key: 'total', header: 'Line total', align: 'right', className: 'w-28', card: 'badge', cell: (l) => <span className="max-md:font-semibold">{money(l.qty * l.unitCost)}</span> },
          ]}
          actions={(l) => <button className="px-2 text-red-500 max-md:py-2 max-md:text-sm" aria-label={`Remove ${l.product.name}`} onClick={() => setLines((x) => x.filter((y) => y.product.id !== l.product.id))}><span className="md:hidden">Remove </span>×</button>}
        />
      </div>

      <div className="card grid grid-cols-2 gap-4 p-4 sm:grid-cols-4 sm:p-5">
        <Field label="Discount"><input className="input" type="number" inputMode="decimal" value={orderDiscount} onChange={(e) => setOrderDiscount(e.target.value)} /></Field>
        <Field label="Shipping"><input className="input" type="number" inputMode="decimal" value={shipping} onChange={(e) => setShipping(e.target.value)} /></Field>
        <Field label="Paid now"><input className="input" type="number" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} /></Field>
        <Field label="Payment method">
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="cash">Cash</option><option value="whish">Whish</option>
          </select>
        </Field>
        <div className="col-span-2 sm:col-span-4"><Field label="Note"><textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
      </div>

      <ErrorText msg={error} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-lg font-semibold">Total: {money(total)}</div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <button className="btn-ghost" onClick={() => router.push('/purchases')}>Cancel</button>
          <button className="btn-primary" disabled={!lines.length || busy} onClick={submit}>{busy ? 'Saving…' : 'Save purchase'}</button>
        </div>
      </div>
    </div>
  );
}
