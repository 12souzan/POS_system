'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, fdate, money } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { downloadCsv } from '@/lib/csv';
import IconBtn from './IconBtn';
import ImportModal from './ImportModal';
import ResponsiveTable from './ResponsiveTable';
import { Icon } from './icons';
import { Badge, ErrorText, Field, Modal, Pager } from './ui';

const LIMIT = 15;
const statusOf = (r: any) => r.saleStatus ?? r.status;
/** Still owes money: not fully paid, and not a draft / returned document. */
export const isUnpaid = (r: any) => r.paymentStatus !== 'paid' && !['returned', 'draft'].includes(statusOf(r));

const SALE_HEADERS = ['invoice', 'date', 'customer', 'product_code', 'qty', 'unit_price', 'discount', 'paid_amount', 'payment_method', 'note'];

/** Shared list for sales (invoices) and purchases. Unpaid rows are orange, returned rows are grey. */
export default function DocumentList({ kind, dueOnly = false }: { kind: 'sales' | 'purchases'; dueOnly?: boolean }) {
  const isSale = kind === 'sales';
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [payRow, setPayRow] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = dueOnly ? `status=unpaid&all=1&search=${encodeURIComponent(search)}`
        : `page=${page}&limit=${LIMIT}&search=${encodeURIComponent(search)}${unpaidOnly ? '&status=unpaid' : ''}`;
      const r = await api(`/${kind}?${qs}`);
      setRows(r.data); setTotal(r.total); setError('');
    } catch (e: any) { setError(e.message); }
  }, [kind, page, search, unpaidOnly, dueOnly]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const act = async (fn: () => Promise<any>) => { try { await fn(); load(); } catch (e: any) { alert(e.message); } };
  const addPayment = (r: any) => { setPayRow(r); setPayAmount((r.grandTotal - r.paidAmount).toFixed(2)); setPayMethod('cash'); };
  const submitPayment = () => {
    const r = payRow; setPayRow(null);
    act(() => api(`/${kind}/${r.id}/payments`, { method: 'POST', body: { amount: Number(payAmount), method: payMethod } }));
  };
  const remove = (r: any) => confirm(`Delete ${r.referenceNo}? Stock will be adjusted back.`) && act(() => api(`/${kind}/${r.id}`, { method: 'DELETE' }));
  const receive = (r: any) => act(() => api(`/purchases/${r.id}/receive`, { method: 'POST' }));
  const giveBack = (r: any) => {
    const note = prompt(`Return / cancel ${r.referenceNo}?\nStock will be corrected. Optional reason:`, '');
    if (note === null) return;
    act(() => api(`/${kind}/${r.id}/return`, { method: 'POST', body: { note } }));
  };

  const exportInvoices = async () => {
    const r = await api('/sales?all=1');
    downloadCsv('invoices.csv', [['invoice', 'date', 'customer', 'total', 'paid', 'due', 'status', 'payment'],
      ...r.data.map((s: any) => [s.referenceNo, fdate(s.createdAt), s.customer?.name ?? '', s.grandTotal, s.paidAmount, +(s.grandTotal - s.paidAmount).toFixed(2), s.saleStatus, s.paymentStatus])]);
  };
  const exportLines = async () => {
    const r = await api('/sales/export/lines');
    const cols = ['invoice', 'date', 'customer', 'product_code', 'product', 'qty', 'unit_price', 'discount', 'line_total', 'paid_amount', 'invoice_total', 'payment_method', 'status', 'note'];
    downloadCsv('invoice-lines.csv', [cols, ...r.map((x: any) => cols.map((c) => x[c]))]);
  };

  const dueTotal = useMemo(() => rows.reduce((a, r) => a + (r.grandTotal - r.paidAmount), 0), [rows]);
  const bySupplier = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => m.set(r.supplier?.name ?? '—', (m.get(r.supplier?.name ?? '—') ?? 0) + r.grandTotal - r.paidAmount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const title = isSale ? 'Invoices' : dueOnly ? 'Due purchases' : 'Purchases';
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input className="input order-first w-full sm:order-4 sm:!w-56" type="search" placeholder={isSale ? 'Search invoice or customer…' : 'Search reference or supplier…'} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {isSale && (
            <>
              <label className="flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-700 sm:order-1">
                <input type="checkbox" checked={unpaidOnly} onChange={(e) => { setUnpaidOnly(e.target.checked); setPage(1); }} /> Unpaid only
              </label>
              <button className="btn-ghost sm:order-2" onClick={exportInvoices}><Icon name="download" className="h-4 w-4" /> Export invoices</button>
              <button className="btn-ghost sm:order-2" onClick={exportLines}><Icon name="download" className="h-4 w-4" /> Export lines</button>
              {can('sales-add') && <button className="btn-ghost sm:order-3" onClick={() => setImporting(true)}><Icon name="upload" className="h-4 w-4" /> Import</button>}
            </>
          )}
          {can(`${kind}-add`) && (
            <Link href={isSale ? '/pos' : '/purchases/new'} className="btn-primary max-sm:order-first max-sm:w-full max-sm:!py-2.5 sm:order-5"><Icon name="plus" className="h-4 w-4" /> {isSale ? 'New sale (POS)' : 'New purchase'}</Link>
          )}
        </div>
      </div>

      {dueOnly && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-orange-700">Total due to suppliers</div>
            <div className="text-2xl font-bold text-orange-700">{money(dueTotal)}</div>
            <div className="text-xs text-orange-600">{rows.length} purchases not fully paid</div>
          </div>
          <div className="card p-4 sm:col-span-2">
            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Due by supplier</div>
            {bySupplier.map(([n, v]) => <div key={n} className="flex justify-between text-sm"><span>{n}</span><span className="font-semibold text-orange-700">{money(v)}</span></div>)}
            {!bySupplier.length && <div className="text-sm text-slate-400">Nothing is due 🎉</div>}
          </div>
        </div>
      )}

      <ErrorText msg={error} />
      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        tableClassName="w-full"
        bodyClassName=""
        rowClassName={(r) => `border-b border-slate-100 ${statusOf(r) === 'returned' ? 'bg-slate-50 text-slate-400' : isUnpaid(r) ? 'bg-orange-50 hover:bg-orange-100' : 'hover:bg-slate-50'}`}
        cardClassName={(r) => (statusOf(r) === 'returned' ? 'bg-slate-50 text-slate-400' : isUnpaid(r) ? 'border-l-4 !border-l-orange-400 bg-orange-50' : '')}
        columns={[
          { key: 'date', header: 'Date', card: 'subtitle', cell: (r) => fdate(r.createdAt),
            cellClassName: (r) => `border-l-4 ${isUnpaid(r) ? 'border-orange-400' : 'border-transparent'}` },
          { key: 'ref', header: 'Invoice', card: 'title', className: 'font-medium', cell: (r) => r.referenceNo },
          { key: 'who', header: isSale ? 'Customer' : 'Supplier', card: 'full', cell: (r) => (isSale ? r.customer : r.supplier)?.name ?? '—' },
          { key: 'total', header: 'Total', cell: (r) => money(r.grandTotal) },
          { key: 'paid', header: 'Paid', cell: (r) => money(r.paidAmount) },
          { key: 'due', header: 'Due', cell: (r) => <span className={isUnpaid(r) ? 'font-semibold text-orange-700' : ''}>{statusOf(r) === 'returned' ? '—' : money(r.grandTotal - r.paidAmount)}</span> },
          { key: 'status', header: 'Status', card: 'badge', cell: (r) => <Badge value={statusOf(r)} /> },
          { key: 'payment', header: 'Payment', card: 'badge', cell: (r) => (statusOf(r) === 'returned' ? '' : <Badge value={r.paymentStatus} />) },
        ]}
        actions={(r) => {
          const unpaid = isUnpaid(r);
          const returned = statusOf(r) === 'returned';
          return (
            <>
              <IconBtn icon="eye" label="Open (payments, details)" tone="brand" href={`/${kind}/${r.id}`} />
              <IconBtn icon="printer" label="Invoice" href={`/${kind}/${r.id}/invoice`} />
              {can(`${kind}-add`) && unpaid && <IconBtn icon="cash" label="Add payment" tone="orange" onClick={() => addPayment(r)} />}
              {!isSale && ['ordered', 'pending'].includes(r.status) && can('purchases-edit') && <IconBtn icon="check" label="Mark as received" tone="green" onClick={() => receive(r)} />}
              {can(`${kind}-edit`) && !returned && statusOf(r) !== 'draft' && <IconBtn icon="undo" label={isSale ? 'Customer return / cancel' : 'Cancel / return purchase'} onClick={() => giveBack(r)} />}
              {can(`${kind}-delete`) && <IconBtn icon="trash" label="Delete" tone="red" onClick={() => remove(r)} />}
            </>
          );
        }}
        after={!dueOnly ? <Pager page={page} total={total} limit={LIMIT} onChange={setPage} /> : null}
      />

      {payRow && (
        <Modal title={`Add payment — ${payRow.referenceNo}`} onClose={() => setPayRow(null)}>
          <div className="space-y-4">
            <p className="text-sm text-slate-500">Due: <b className="text-orange-700">{money(payRow.grandTotal - payRow.paidAmount)}</b></p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount"><input className="input" type="number" step="any" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} /></Field>
              <Field label="Method">
                <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}><option value="cash">Cash</option><option value="whish">Whish</option></select>
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setPayRow(null)}>Cancel</button>
              <button className="btn-primary" disabled={!(Number(payAmount) > 0)} onClick={submitPayment}>Save payment</button>
            </div>
          </div>
        </Modal>
      )}
      {importing && (
        <ImportModal title="Import invoices (CSV)" endpoint="/sales/import" headers={SALE_HEADERS} stockOption
          example={['INV-001', '2026-11-29', 'Souzan', 'LED-9W', 2, 1.5, 0, 3, 'cash', '']}
          hint="One row per product line. Rows with the same 'invoice' value become one invoice. The customer is created if missing; products are matched by code. You can import the file produced by 'Export lines'."
          onClose={() => setImporting(false)} onDone={load} />
      )}
    </div>
  );
}
