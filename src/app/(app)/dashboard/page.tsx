'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge, ErrorText } from '@/components/ui';
import { api, fdate, money } from '@/lib/api';

const Stat = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <div className="card p-4">
    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
    <div className="mt-1 break-words text-xl font-semibold sm:text-2xl">{value}</div>
    {sub && <div className="text-xs text-slate-400">{sub}</div>}
  </div>
);

export default function Dashboard() {
  const [d, setD] = useState<any>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/dashboard?start=${start}&end=${end}`).then(setD).catch((e) => setError(e.message));
  }, [start, end]);

  if (!d) return <ErrorText msg={error} />;
  const max = Math.max(1, ...d.monthly.map((m: any) => Math.max(m.sales, m.purchases)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <div className="flex w-full items-center gap-2 text-sm sm:w-auto">
          <input type="date" className="input min-w-0 flex-1 sm:!w-40 sm:flex-none" value={start} onChange={(e) => setStart(e.target.value)} />
          <span>to</span>
          <input type="date" className="input min-w-0 flex-1 sm:!w-40 sm:flex-none" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      <p className="text-xs text-slate-500">Showing {d.range.from} → {d.range.to} (defaults to this month)</p>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        <Stat label="Sales" value={money(d.sales.total)} sub={`${d.sales.count} completed sales`} />
        <Stat label="Purchases" value={money(d.purchases.total)} sub={`${d.purchases.count} purchases`} />
        <Stat label="Profit" value={money(d.profit)} sub="sales − product cost" />
        <Stat label="Customers owe" value={money(d.due)} sub={`${d.dueCount} unpaid invoices`} />
        <Link href="/purchases/due" className="col-span-2 sm:col-span-1"><div className="card h-full border-orange-200 bg-orange-50 p-4"><div className="text-xs font-medium uppercase tracking-wide text-orange-700">You owe suppliers</div><div className="mt-1 text-xl font-semibold text-orange-700 sm:text-2xl">{money(d.purchaseDue)}</div><div className="text-xs text-orange-600">{d.purchaseDueCount} due purchases →</div></div></Link>
      </div>

      <div className="card p-4 sm:p-5">
        <h2 className="mb-4 font-semibold">Last 12 months</h2>
        <div className="flex h-48 items-end gap-1 sm:gap-3">
          {d.monthly.map((m: any) => (
            <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-40 w-full items-end justify-center gap-1">
                <div className="w-1/2 rounded-t bg-brand-500" style={{ height: `${(m.sales / max) * 100}%` }} title={`Sales ${money(m.sales)}`} />
                <div className="w-1/2 rounded-t bg-amber-400" style={{ height: `${(m.purchases / max) * 100}%` }} title={`Purchases ${money(m.purchases)}`} />
              </div>
              <span className="text-[10px] text-slate-500">{m.month.slice(5)}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-xs text-slate-500">
          <span><i className="mr-1 inline-block h-2 w-2 rounded bg-brand-500" />Sales</span>
          <span><i className="mr-1 inline-block h-2 w-2 rounded bg-amber-400" />Purchases</span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5">
          <h2 className="mb-3 font-semibold">Recent sales</h2>
          {d.recentSales.map((s: any) => (
            <div key={s.id} className={`flex items-center justify-between border-b border-slate-100 py-2 text-sm last:border-0 ${s.paymentStatus !== 'paid' ? 'rounded-lg bg-orange-50 px-2' : ''}`}>
              <div><div className="font-medium">{s.referenceNo}</div><div className="text-xs text-slate-500">{s.customer ?? '—'} · {fdate(s.createdAt)}</div></div>
              <div className="text-right"><div>{money(s.grandTotal)}</div><Badge value={s.paymentStatus} /></div>
            </div>
          ))}
          {!d.recentSales.length && <p className="text-sm text-slate-400">No sales yet</p>}
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-semibold">Top products</h2>
          {d.topProducts.map((p: any) => (
            <div key={p.name} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0">
              <span>{p.name}</span><span className="text-slate-500">{p.qty} sold · {money(p.amount)}</span>
            </div>
          ))}
          {!d.topProducts.length && <p className="text-sm text-slate-400">No data</p>}
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-semibold">Low stock</h2>
          {d.lowStock.map((p: any) => (
            <div key={p.id} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-0">
              <span>{p.name}</span><span className="font-medium text-red-600">{p.qty} / {p.alertQuantity}</span>
            </div>
          ))}
          {!d.lowStock.length && <p className="text-sm text-slate-400">All good</p>}
        </div>
      </div>
    </div>
  );
}
