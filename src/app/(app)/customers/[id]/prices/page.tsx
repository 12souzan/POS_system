'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import ResponsiveTable from '@/components/ResponsiveTable';
import { ErrorText } from '@/components/ui';
import { api, fdate, money } from '@/lib/api';
import { downloadCsv } from '@/lib/csv';

const DIFF = (d: number) => (d > 0.001 ? 'text-emerald-600' : d < -0.001 ? 'text-orange-600' : 'text-slate-400');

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
        <div className="flex flex-wrap gap-2">
          <Link href={`/customers/${id}`} className="btn-ghost"><Icon name="file" className="h-4 w-4" /> Invoices & statement</Link>
          <button className="btn-ghost" onClick={exportCsv}><Icon name="download" className="h-4 w-4" /> Export</button>
          <button className="btn-primary" onClick={() => window.print()}><Icon name="printer" className="h-4 w-4" /> Print</button>
        </div>
      </div>

      <div className="print-area card space-y-4 bg-white p-4 sm:p-6">
        <div>
          <h1 className="text-xl font-semibold">Price log — {customer.name}</h1>
          <p className="text-sm text-slate-500">{products.length} products sold · the <b>last price</b> is offered automatically next time in the POS</p>
        </div>
        <input type="search" className="input print:hidden sm:!w-72" placeholder="Search product…" value={search} onChange={(e) => setSearch(e.target.value)} />

        <ResponsiveTable
          rows={products}
          rowKey={(p) => p.productId}
          wrapClassName=""
          bodyClassName=""
          empty="No sales to this customer yet"
          rowClassName={() => 'border-b border-slate-100 hover:bg-slate-50'}
          columns={[
            { key: 'product', header: 'Product', cell: (p) => <><div className="font-medium">{p.name}</div><div className="text-xs font-normal text-slate-400">{p.code}</div></> },
            { key: 'last', header: 'Last price', align: 'right', card: 'badge', className: 'font-semibold',
              cell: (p) => <span className="font-semibold">{money(p.last.price)} <span className="text-xs font-normal text-slate-400">/ {p.unit}</span></span> },
            { key: 'main', header: 'Main price', align: 'right', className: 'text-slate-500', cell: (p) => money(p.mainPrice) },
            { key: 'diff', header: 'Difference', align: 'right',
              cell: (p) => { const d = p.last.price - p.mainPrice; return <span className={DIFF(d)}>{Math.abs(d) < 0.001 ? '—' : `${d > 0 ? '+' : ''}${money(d)}`}</span>; } },
            { key: 'times', header: 'Times', align: 'right', cell: (p) => p.rows.length },
            { key: 'lastSold', header: 'Last sold', cell: (p) => fdate(p.last.date) },
          ]}
          actions={(p) => (
            <button className="rounded-lg px-2 py-2 text-sm text-brand-600 hover:underline md:py-0" onClick={() => setOpen(open === p.productId ? null : p.productId)}>{open === p.productId ? 'Hide history' : 'History'}</button>
          )}
          expanded={(p) => (open !== p.productId ? null : (
            <ResponsiveTable
              rows={p.rows}
              rowKey={(r: any) => r.id}
              wrapClassName=""
              headClassName=""
              bodyClassName=""
              tableClassName="w-full text-xs"
              rowClassName={() => 'border-t border-slate-200'}
              columns={[
                { key: 'date', header: 'Date', card: 'subtitle', className: '!px-3 !py-1.5 !text-xs', cell: (r: any) => fdate(r.date) },
                { key: 'inv', header: 'Invoice', card: 'title', className: '!px-3 !py-1.5 !text-xs', cell: (r: any) => <Link className="text-brand-600 hover:underline" href={`/sales/${r.saleId}`}>{r.invoice}</Link> },
                { key: 'qty', header: 'Qty', align: 'right', className: '!px-3 !py-1.5 !text-xs', cell: (r: any) => `${r.qty} ${r.unit}` },
                { key: 'price', header: 'Price', align: 'right', card: 'badge', className: '!px-3 !py-1.5 !text-xs font-medium', cell: (r: any) => <span className="font-medium">{money(r.price)}</span> },
                { key: 'change', header: 'Change', align: 'right', className: '!px-3 !py-1.5 !text-xs',
                  cell: (r: any, i: number) => {
                    const older = p.rows[i + 1]; const ch = older ? r.price - older.price : null;
                    return <span className={ch == null ? 'text-slate-400' : DIFF(ch)}>{ch == null ? 'first sale' : Math.abs(ch) < 0.001 ? 'same' : `${ch > 0 ? '+' : ''}${money(ch)}`}</span>;
                  } },
              ]}
            />
          ))}
        />
      </div>
    </div>
  );
}
