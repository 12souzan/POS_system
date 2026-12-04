'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, fdate, money } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import IconBtn from './IconBtn';
import { Icon } from './icons';
import { isUnpaid } from './DocumentList';
import ResponsiveTable from './ResponsiveTable';
import ReturnItemsModal from './ReturnItemsModal';
import { Badge, ErrorText, Field } from './ui';

const today = () => new Date().toLocaleDateString('en-CA');
const day = (d: any) => new Date(d).toLocaleDateString('en-CA');

/** One invoice / purchase: items, every payment transaction (add / edit / delete with notes), return and notes. */
export default function DocumentDetail({ kind }: { kind: 'sales' | 'purchases' }) {
  const isSale = kind === 'sales';
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useAuth();
  const [doc, setDoc] = useState<any>(null);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [add, setAdd] = useState({ amount: '', method: 'cash', date: today(), note: '' });
  const [edit, setEdit] = useState<any>(null);
  const [returning, setReturning] = useState(false);
  const [rf, setRf] = useState({ amount: '', method: 'cash', note: '' });
  const [note, setNote] = useState('');
  const [supplierId, setSupplierId] = useState('');

  const apply = (d: any) => { setDoc(d); setNote(d.note ?? ''); setSupplierId(d.supplierId ? String(d.supplierId) : ''); setAdd((a) => ({ ...a, amount: Math.max(d.grandTotal - d.paidAmount, 0).toFixed(2), note: '' })); setRf({ amount: Math.max(d.paidAmount - d.grandTotal, 0).toFixed(2), method: 'cash', note: '' }); };
  useEffect(() => {
    api(`/${kind}/${id}`).then(apply).catch((e) => setError(e.message));
    if (!isSale) api('/suppliers?all=1').then((r) => setSuppliers(r.data)).catch(() => {});
  }, [kind, id, isSale]);

  const run = async (fn: () => Promise<any>) => { setError(''); try { apply(await fn()); } catch (e: any) { setError(e.message); } };
  if (!doc) return <ErrorText msg={error} />;

  const returned = (doc.saleStatus ?? doc.status) === 'returned';
  const due = Math.max(doc.grandTotal - doc.paidAmount, 0);
  const over = Math.max(doc.paidAmount - doc.grandTotal, 0);
  const canReturnItems = can(`${kind}-edit`) && (isSale ? doc.saleStatus === 'completed' : doc.status === 'received');
  const base = `/${kind}/${id}`;

  const giveBack = () => {
    const reason = prompt(`Return / cancel ${doc.referenceNo}?\nStock will be corrected. Optional reason:`, '');
    if (reason === null) return;
    run(() => api(`${base}/return`, { method: 'POST', body: { note: reason } }));
  };
  const del = async () => {
    if (!confirm(`Delete ${doc.referenceNo} completely?`)) return;
    try { await api(base, { method: 'DELETE' }); router.push(`/${kind}`); } catch (e: any) { setError(e.message); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn-ghost" onClick={() => router.push(`/${kind}`)}><Icon name="back" className="h-4 w-4" /> {isSale ? 'Invoices' : 'Purchases'}</button>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => router.push(`${base}/invoice`)}><Icon name="printer" className="h-4 w-4" /> Invoice</button>
          {!isSale && ['ordered', 'pending'].includes(doc.status) && can('purchases-edit') && <button className="btn-ghost" onClick={() => run(() => api(`${base}/receive`, { method: 'POST' }))}><Icon name="check" className="h-4 w-4" /> Mark received</button>}
          {canReturnItems && <button className="btn-ghost" onClick={() => setReturning(true)}><Icon name="undo" className="h-4 w-4" /> Return items</button>}
          {can(`${kind}-edit`) && !returned && (doc.saleStatus ?? doc.status) !== 'draft' && <button className="btn-ghost" onClick={giveBack}><Icon name="undo" className="h-4 w-4" /> {isSale ? 'Customer return' : 'Cancel / return'}</button>}
          {can(`${kind}-delete`) && <button className="btn-ghost text-red-600" onClick={del}><Icon name="trash" className="h-4 w-4" /> Delete</button>}
        </div>
      </div>
      <ErrorText msg={error} />

      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{doc.referenceNo}</h1>
            <div className="text-sm text-slate-500">{fdate(doc.createdAt)} · {(isSale ? doc.customer : doc.supplier)?.name ?? (isSale ? 'Walk-in customer' : 'No supplier')} · by {doc.user?.name ?? '—'}</div>
          </div>
          <div className="flex gap-2"><Badge value={doc.saleStatus ?? doc.status} />{!returned && <Badge value={doc.paymentStatus} />}</div>
        </div>
        {returned && <div className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">This {isSale ? 'invoice' : 'purchase'} was returned / cancelled. Stock was corrected.{!isSale && doc.paidAmount > 0 && <> You paid <b>{money(doc.paidAmount)}</b> — ask the supplier for a refund.</>}{isSale && doc.paidAmount > 0 && <> The customer paid <b>{money(doc.paidAmount)}</b> — refund it if needed.</>}</div>}

        <div className="mt-4">
          <ResponsiveTable
            rows={doc.items}
            rowKey={(i: any) => i.id}
            wrapClassName=""
            headClassName=""
            empty="No items"
            columns={[
              { key: 'product', header: 'Product', cell: (i: any) => i.product?.name },
              { key: 'qty', header: 'Qty', cell: (i: any) => <>{i.qty} {i.product?.unit?.unitCode}{i.returnedQty > 0 && <span className="ml-1 text-xs text-orange-600">({i.returnedQty} returned)</span>}</> },
              { key: 'price', header: `${isSale ? 'Price' : 'Cost'} / unit`, cell: (i: any) => money(isSale ? i.unitPrice : i.unitCost) },
              { key: 'total', header: 'Total', align: 'right', card: 'badge', cell: (i: any) => <span className="font-semibold">{money(i.total)}</span> },
            ]}
          />
        </div>
        <div className="mt-3 space-y-0.5 text-right text-sm">
          {doc.orderDiscount > 0 && <div>Discount: − {money(doc.orderDiscount)}</div>}
          {doc.shippingCost > 0 && <div>Shipping: {money(doc.shippingCost)}</div>}
          <div className="text-lg font-semibold">Total: {money(doc.grandTotal)}</div>
        </div>
      </div>

      {!!doc.returns?.length && (
        <div className="card p-5">
          <h2 className="mb-3 font-semibold">Returned items</h2>
          <ResponsiveTable
            rows={doc.returns}
            rowKey={(r: any) => r.id}
            wrapClassName=""
            headClassName=""
            columns={[
              { key: 'date', header: 'Date', card: 'subtitle', cell: (r: any) => fdate(r.createdAt) },
              { key: 'product', header: 'Product', card: 'title', cell: (r: any) => r.product?.name },
              { key: 'qty', header: 'Qty', align: 'right', cell: (r: any) => r.qty },
              { key: 'note', header: 'Reason', className: 'text-slate-500', cell: (r: any) => r.note || '—' },
              { key: 'value', header: 'Value', align: 'right', card: 'badge', className: 'font-medium text-orange-700', cell: (r: any) => <span className="font-medium text-orange-700">− {money(r.amount)}</span> },
            ]}
          />
        </div>
      )}

      <div className={`card p-4 sm:p-5 ${isUnpaid(doc) ? 'border-orange-300' : ''}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Payments (transactions)</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>Total <b>{money(doc.grandTotal)}</b></span>
            <span>Paid <b className="text-emerald-600">{money(doc.paidAmount)}</b></span>
            <span className={due > 0.001 && !returned ? 'font-semibold text-orange-700' : ''}>Due <b>{returned ? '—' : money(due)}</b></span>
          </div>
        </div>
        <ResponsiveTable
          rows={doc.payments}
          rowKey={(p: any) => p.id}
          wrapClassName=""
          headClassName=""
          empty="No payments yet"
          rowClassName={(p: any) => (edit?.id === p.id ? 'bg-brand-50/40' : undefined)}
          columns={[
            { key: 'n', header: '#', card: 'hidden', cell: (_p: any, n: number) => n + 1 },
            { key: 'date', header: 'Date', card: 'subtitle', cardLabel: 'Date',
              cell: (p: any) => (edit?.id === p.id ? <input type="date" className="input" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /> : fdate(p.createdAt)) },
            { key: 'method', header: 'Method', className: 'capitalize',
              cell: (p: any) => (edit?.id === p.id
                ? <select className="input" value={edit.method} onChange={(e) => setEdit({ ...edit, method: e.target.value })}><option value="cash">Cash</option><option value="whish">Whish</option></select>
                : <span className="capitalize">{p.method}{p.amount < 0 && <span className="ml-1 rounded bg-orange-100 px-1.5 text-[10px] font-semibold uppercase text-orange-700">refund</span>}</span>) },
            { key: 'note', header: 'Note', card: 'full', className: 'text-slate-500',
              cell: (p: any) => (edit?.id === p.id ? <input className="input" value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="Note" /> : p.note || (<span className="text-slate-300">—</span>)) },
            { key: 'amount', header: 'Amount', align: 'right', card: 'title',
              cellClassName: (p: any) => (edit?.id === p.id ? undefined : `font-medium ${p.amount < 0 ? 'text-orange-600' : ''}`),
              cell: (p: any) => (edit?.id === p.id
                ? <input type="number" inputMode="decimal" step="any" className="input text-right" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} />
                : <span className={p.amount < 0 ? 'text-orange-600' : ''}>{p.amount < 0 ? '− ' : ''}{money(Math.abs(p.amount))}</span>) },
          ]}
          actions={(p: any) => (edit?.id === p.id ? (
            <>
              <IconBtn icon="check" label="Save" tone="green" onClick={async () => { await run(() => api(`${base}/payments/${p.id}`, { method: 'PATCH', body: { amount: Number(edit.amount), method: edit.method, date: edit.date, note: edit.note } })); setEdit(null); }} />
              <IconBtn icon="x" label="Cancel" onClick={() => setEdit(null)} />
            </>
          ) : (can(`${kind}-edit`) && p.amount > 0) || can(`${kind}-delete`) ? (
            <>
              {can(`${kind}-edit`) && p.amount > 0 && <IconBtn icon="pencil" label="Edit payment" tone="brand" onClick={() => setEdit({ id: p.id, amount: String(p.amount), method: p.method, date: day(p.createdAt), note: p.note ?? '' })} />}
              {can(`${kind}-delete`) && <IconBtn icon="trash" label="Delete payment" tone="red" onClick={() => confirm('Delete this payment?') && run(() => api(`${base}/payments/${p.id}`, { method: 'DELETE' }))} />}
            </>
          ) : null)}
        />


        {over > 0.001 && !returned && (
          <div className="mt-4 rounded-xl bg-orange-50 p-4">
            <div className="mb-2 text-sm font-semibold text-orange-800">{isSale ? 'The customer paid' : 'You paid'} {money(over)} more than the {isSale ? 'invoice' : 'purchase'} total now ({money(doc.grandTotal)}).</div>
            {can(`${kind}-add`) && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <Field label="Refund amount"><input className="input" type="number" inputMode="decimal" step="any" value={rf.amount} onChange={(e) => setRf({ ...rf, amount: e.target.value })} /></Field>
                <Field label="Method"><select className="input" value={rf.method} onChange={(e) => setRf({ ...rf, method: e.target.value })}><option value="cash">Cash</option><option value="whish">Whish</option></select></Field>
                <div className="col-span-2"><Field label="Note"><input className="input" value={rf.note} onChange={(e) => setRf({ ...rf, note: e.target.value })} placeholder="Refund" /></Field></div>
                <div className="col-span-2 flex items-end sm:col-span-1"><button className="btn-primary w-full" disabled={!(Number(rf.amount) > 0)} onClick={() => run(() => api(`${base}/refunds`, { method: 'POST', body: { amount: Number(rf.amount), method: rf.method, note: rf.note } }))}>Register refund</button></div>
              </div>
            )}
          </div>
        )}

        {can(`${kind}-add`) && !returned && due > 0.001 && (
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-orange-50 p-4 sm:grid-cols-5">
            <Field label="Amount"><input className="input" type="number" inputMode="decimal" step="any" value={add.amount} onChange={(e) => setAdd({ ...add, amount: e.target.value })} /></Field>
            <Field label="Method"><select className="input" value={add.method} onChange={(e) => setAdd({ ...add, method: e.target.value })}><option value="cash">Cash</option><option value="whish">Whish</option></select></Field>
            <div className="col-span-2 sm:col-span-1"><Field label="Date"><input type="date" className="input" value={add.date} onChange={(e) => setAdd({ ...add, date: e.target.value })} /></Field></div>
            <div className="col-span-2"><Field label="Note"><input className="input" value={add.note} onChange={(e) => setAdd({ ...add, note: e.target.value })} placeholder="e.g. second instalment" /></Field></div>
            <div className="col-span-2 flex justify-end sm:col-span-5">
              <button className="btn-primary max-sm:w-full max-sm:!py-2.5" disabled={!(Number(add.amount) > 0)} onClick={() => run(() => api(`${base}/payments`, { method: 'POST', body: { amount: Number(add.amount), method: add.method, date: add.date, note: add.note } }))}>
                <Icon name="plus" className="h-4 w-4" /> Add payment
              </button>
            </div>
          </div>
        )}
      </div>

      {can(`${kind}-edit`) && (
        <div className="card space-y-3 p-5">
          <h2 className="font-semibold">Notes{!isSale && ' & supplier'}</h2>
          {!isSale && (
            <Field label="Supplier">
              <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">— none —</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Note (printed on the invoice)"><textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="flex justify-end"><button className="btn-primary" onClick={() => run(() => api(base, { method: 'PATCH', body: isSale ? { note } : { note, supplierId: supplierId ? +supplierId : null } }))}>Save</button></div>
        </div>
      )}
      {returning && <ReturnItemsModal kind={kind} doc={doc} onClose={() => setReturning(false)} onDone={(d) => { apply(d); setReturning(false); }} />}
    </div>
  );
}
