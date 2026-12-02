'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { ErrorText } from '@/components/ui';
import { api, fdate, money } from '@/lib/api';
import { downloadCsv } from '@/lib/csv';

/** Price log of one customer: every product we sold him, at which price, and every time it changed. */
export default function CustomerPriceLog() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [customer, setCustomer] = useState<any>(null);
  const [log, setLog] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api(`/customers/${id}`), api(`/customers/${id}/price-log`)]).then(([c, l]) => { setCustomer(c); setLog(l); }).catch((e) => setError(e.message));
  }, [id]);

  const products = useMemo(() => {
    const m = new Map<number, any>();
    log.forEach((r) => { // newest first
      const cur = m.get(r.productId);
      if (!cur) m.set(r.productId, { productId: r.productId, name: r.name, code: r.code, unit: r.unit, mainPrice: r.mainPrice, last: r, rows: [r] });
      else cur.rows.push(r);
    });
    const q = search.trim().toLowerCase();
    return [...m.values()].filter((p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));
  }, [log, search]);

  if (!customer) return <ErrorText msg={error} />;
  const exportCsv = () => downloadCsv(`prices-${customer.name}.csv`, [['date', 'invoice', 'product_code', 'product', 'qty', 'unit', 'price', 'main_price'],
    ...log.map((r) => [fdate(r.date), r.invoice, r.code, r.name, r.qty, r.unit, r.price, r.mainPrice])]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <button className="btn-ghost" onClick={() => router.push('/customers')}><Icon name="back" className="h-4 w-4" /> Customers</button>
        <div className="flex gap-2">
          <Link href={`/customers/${id}`} className="btn-ghost"><Icon name="file" className="h-4 w-4" /> Invoices & statement</Link>
          <button className="btn-ghost" onClick={exportCsv}><Icon name="download" className="h-4 w-4" /> Export</button>
          <button className="btn-primary" onClick={() => window.print()}><Icon name="printer" className="h-4 w-4" /> Print</button>
        </div>
      </div>

      <div className="print-area card space-y-4 bg-white p-6">
        <div>
          <h1 className="text-xl font-semibold">Price log — {customer.name}</h1>
          <p className="text-sm text-slate-500">{products.length} products sold · the <b>last price</b> is offered automatically next time in the POS</p>
        </div>
        <input className="input !w-72 print:hidden" placeholder="Search product…" value={search} onChange={(e) => setSearch(e.target.value)} />

        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50"><tr>
            <th className="th">Product</th><th className="th text-right">Last price</th><th className="th text-right">Main price</th><th className="th text-right">Difference</th><th className="th text-right">Times</th><th className="th">Last sold</th><th className="th print:hidden" />
          </tr></thead>
          <tbody>
            {products.map((p) => {
              const diff = p.last.price - p.mainPrice;
              return (
                <Fragment key={p.productId}>
                  <tr className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="td"><div className="font-medium">{p.name}</div><div className="text-xs text-slate-400">{p.code}</div></td>
                    <td className="td text-right font-semibold">{money(p.last.price)} <span className="text-xs font-normal text-slate-400">/ {p.unit}</span></td>
                    <td className="td text-right text-slate-500">{money(p.mainPrice)}</td>
                    <td className={`td text-right ${diff > 0.001 ? 'text-emerald-600' : diff < -0.001 ? 'text-orange-600' : 'text-slate-400'}`}>{Math.abs(diff) < 0.001 ? '—' : `${diff > 0 ? '+' : ''}${money(diff)}`}</td>
                    <td className="td text-right">{p.rows.length}</td>
                    <td className="td">{fdate(p.last.date)}</td>
                    <td className="td print:hidden"><button className="text-brand-600 hover:underline" onClick={() => setOpen(open === p.productId ? null : p.productId)}>{open === p.productId ? 'Hide' : 'History'}</button></td>
                  </tr>
                  {open === p.productId && (
                    <tr><td colSpan={7} className="bg-slate-50 px-6 py-3">
                      <table className="w-full text-xs">
                        <thead><tr><th className="th">Date</th><th className="th">Invoice</th><th className="th text-right">Qty</th><th className="th text-right">Price</th><th className="th text-right">Change</th></tr></thead>
                        <tbody>
                          {p.rows.map((r: any, i: number) => {
                            const older = p.rows[i + 1]; const ch = older ? r.price - older.price : null;
                            return (
                              <tr key={r.id} className="border-t border-slate-200">
                                <td className="px-3 py-1.5">{fdate(r.date)}</td>
                                <td className="px-3 py-1.5"><Link className="text-brand-600 hover:underline" href={`/sales/${r.saleId}`}>{r.invoice}</Link></td>
                                <td className="px-3 py-1.5 text-right">{r.qty} {r.unit}</td><td className="px-3 py-1.5 text-right font-medium">{money(r.price)}</td>
                                <td className={`px-3 py-1.5 text-right ${ch == null ? 'text-slate-400' : ch > 0 ? 'text-emerald-600' : ch < 0 ? 'text-orange-600' : 'text-slate-400'}`}>{ch == null ? 'first sale' : Math.abs(ch) < 0.001 ? 'same' : `${ch > 0 ? '+' : ''}${money(ch)}`}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
            {!products.length && <tr><td colSpan={7} className="td py-8 text-center text-slate-400">No sales to this customer yet</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
