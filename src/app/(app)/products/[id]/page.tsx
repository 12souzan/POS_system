'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { RichView } from '@/components/RichText';
import { ErrorText } from '@/components/ui';
import { api, fdate, imgUrl, money } from '@/lib/api';
import ResponsiveTable from '@/components/ResponsiveTable';

/** Product card + who bought it and at which price (log by customer). The main price is only changed in the product form. */
export default function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [p, setP] = useState<any>(null);
  const [log, setLog] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api(`/products/${id}`), api(`/products/${id}/price-log`)]).then(([pr, l]) => { setP(pr); setLog(l); }).catch((e) => setError(e.message));
  }, [id]);

  // one row per customer = the LAST price (log is newest first)
  const byCustomer = useMemo(() => {
    const m = new Map<string, any>();
    log.forEach((r) => { const k = String(r.customerId ?? 'walk'); const cur = m.get(k); if (!cur) m.set(k, { ...r, times: 1 }); else cur.times++; });
    return [...m.values()];
  }, [log]);

  if (!p) return <ErrorText msg={error} />;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <button className="btn-ghost" onClick={() => router.push('/products')}><Icon name="back" className="h-4 w-4" /> Products</button>

      <div className="card flex flex-col gap-5 p-4 sm:flex-row sm:p-6">
        <div className="flex h-48 w-full shrink-0 sm:h-40 sm:w-40 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-300">
          {p.image
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={imgUrl(p.image)} alt={p.name} className="h-full w-full object-cover" />
            : <Icon name="image" className="h-10 w-10" />}
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <h1 className="text-xl font-semibold">{p.name}</h1>
            <div className="text-sm text-slate-500">{p.code} · {[p.category?.name, p.brand?.title].filter(Boolean).join(' · ')}</div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Cost / {p.unit?.unitCode}</div><div className="font-semibold">{money(p.cost)}</div></div>
            <div className="rounded-lg bg-brand-50 p-3"><div className="text-xs text-slate-500">Main price / {p.unit?.unitCode}</div><div className="font-semibold text-brand-700">{money(p.price)}</div></div>
            <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">In stock</div><div className="font-semibold">{p.qty} {p.unit?.unitCode}</div></div>
          </div>
          <RichView html={p.details} />
        </div>
      </div>

      <div className="card p-4 sm:p-6">
        <h2 className="mb-1 font-semibold">Customers and the price they paid</h2>
        <p className="mb-4 text-sm text-slate-500">The last price each customer paid is offered automatically next time you sell them this product (you can still change it in the POS).</p>
        <ResponsiveTable
          rows={byCustomer}
          rowKey={(r) => r.customerId ?? 'walk'}
          wrapClassName=""
          headClassName=""
          empty="Not sold yet"
          columns={[
            { key: 'customer', header: 'Customer', cell: (r) => (r.customerId ? <Link className="text-brand-600 hover:underline" href={`/customers/${r.customerId}/prices`}>{r.customer}</Link> : r.customer) },
            { key: 'price', header: `Last price / ${p.unit?.unitCode ?? 'unit'}`, align: 'right', card: 'badge', className: 'font-semibold', cell: (r) => <span className="font-semibold">{money(r.price)}</span> },
            { key: 'vs', header: 'vs main price', align: 'right',
              cell: (r) => <span className={r.price > p.price ? 'text-emerald-600' : r.price < p.price ? 'text-orange-600' : 'text-slate-400'}>{r.price === p.price ? '—' : `${r.price > p.price ? '+' : ''}${money(r.price - p.price)}`}</span> },
            { key: 'times', header: 'Times bought', align: 'right', cell: (r) => r.times },
            { key: 'last', header: 'Last sold', card: 'full', cell: (r) => <><Link className="text-brand-600 hover:underline" href={`/sales/${r.saleId}`}>{r.invoice}</Link> · {fdate(r.date)}</> },
          ]}
        />
      </div>
    </div>
  );
}
