'use client';
import { useMemo, useState } from 'react';
import { api, money } from '@/lib/api';
import ResponsiveTable from './ResponsiveTable';
import { ErrorText, Field, Modal } from './ui';

/**
 * Partial return: pick the items (and how many of each) that come back. The preview uses exactly the same formulas as the
 * server (api/src/common/item-returns.ts): lines shrink, the order discount shrinks proportionally, the total goes down,
 * stock moves, and the money can be refunded at once (never more than what was overpaid).
 */
export default function ReturnItemsModal({ kind, doc, onClose, onDone }: { kind: 'sales' | 'purchases'; doc: any; onClose: () => void; onDone: (doc: any) => void }) {
  const isSale = kind === 'sales';
  const priceKey = isSale ? 'unitPrice' : 'unitCost';
  const [qty, setQty] = useState<Record<number, string>>({});
  const [note, setNote] = useState('');
  const [refundNow, setRefundNow] = useState(true);
  const [method, setMethod] = useState('cash');
  const [refundAmount, setRefundAmount] = useState<string | null>(null); // null = suggested amount
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const calc = useMemo(() => {
    const sub0 = Number(isSale ? doc.totalPrice : doc.totalCost);
    const ratio = sub0 > 0 ? Number(doc.orderDiscount) / sub0 : 0;
    let newSub = 0, anyLeft = false, anyReturned = false, value = 0;
    const rows = doc.items.map((i: any) => {
      const q = Math.min(Math.max(Number(qty[i.id] || 0), 0), i.qty);
      const discShare = i.qty > 0 ? Number(i.discount) * (q / i.qty) : 0;
      const left = i.qty - q;
      const total = Number(i[priceKey]) * left - (Number(i.discount) - discShare);
      if (left > 1e-9) anyLeft = true;
      if (q > 0) anyReturned = true;
      newSub += total;
      value += (Number(i[priceKey]) * q - discShare) * (1 - ratio);
      return { id: i.id, q, left };
    });
    const allGone = !anyLeft;
    const newGrand = allGone ? 0 : newSub - ratio * newSub + Number(doc.shippingCost);
    const overpaid = Math.max(Number(doc.paidAmount) - newGrand, 0);
    return { rows, newGrand, overpaid, anyReturned, allGone, value: allGone ? Number(doc.grandTotal) : Number(doc.grandTotal) - newGrand };
  }, [qty, doc, isSale, priceKey]);

  const refund = refundNow ? Math.min(refundAmount === null ? calc.overpaid : Number(refundAmount || 0), calc.overpaid) : 0;

  const submit = async () => {
    setBusy(true); setError('');
    try {
      const items = doc.items.filter((i: any) => Number(qty[i.id]) > 0).map((i: any) => ({ itemId: i.id, qty: Number(qty[i.id]) }));
      const res = await api(`/${kind}/${doc.id}/return-items`, { method: 'POST', body: { items, note, refund: refund > 0.001 ? { amount: Math.round(refund * 100) / 100, method } : null } });
      onDone(res);
    } catch (e: any) { setError(e.message); setBusy(false); }
  };

  return (
    <Modal title={`Return items — ${doc.referenceNo}`} onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <p className="text-slate-500">{isSale ? 'Choose what the customer brings back. Stock goes up' : 'Choose what you send back to the supplier. Stock goes down'} and the {isSale ? 'invoice' : 'purchase'} total is reduced.</p>
        <ResponsiveTable
          rows={doc.items}
          rowKey={(i: any) => i.id}
          wrapClassName=""
          headClassName=""
          tableClassName="w-full"
          rowClassName={(i: any) => (i.qty <= 0 ? 'text-slate-300' : undefined)}
          columns={[
            { key: 'product', header: 'Product', cell: (i: any) => <>{i.product?.name}{i.returnedQty > 0 && <span className="ml-2 text-xs font-normal text-orange-600">({i.returnedQty} already returned)</span>}</> },
            { key: 'qty', header: 'Qty now', align: 'right', cell: (i: any) => `${i.qty} ${i.product?.unit?.unitCode ?? ''}` },
            { key: 'price', header: `${isSale ? 'Price' : 'Cost'} / unit`, align: 'right', cell: (i: any) => money(i[priceKey]) },
            { key: 'ret', header: 'Return qty', className: 'w-40', card: 'full',
              cell: (i: any) => (
                <div className="flex items-center gap-1">
                  <input type="number" inputMode="decimal" min={0} max={i.qty} step="any" disabled={i.qty <= 0} className="input !px-2" value={qty[i.id] ?? ''} placeholder="0" onChange={(e) => setQty({ ...qty, [i.id]: e.target.value })} />
                  <button type="button" disabled={i.qty <= 0} className="rounded px-2 py-1 text-xs text-brand-600 hover:bg-brand-50 max-md:px-3 max-md:py-2.5 max-md:text-sm" onClick={() => setQty({ ...qty, [i.id]: String(i.qty) })}>all</button>
                </div>
              ) },
          ]}
        />

        <Field label="Reason / note"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. wrong size, damaged…" /></Field>

        <div className="space-y-1 rounded-xl bg-slate-50 p-4">
          <div className="flex justify-between"><span>Value of the returned items</span><b>{money(calc.value)}</b></div>
          <div className="flex flex-wrap justify-between gap-x-3"><span>{isSale ? 'Invoice' : 'Purchase'} total</span><span>{money(doc.grandTotal)} → <b>{money(calc.newGrand)}</b></span></div>
          <div className="flex justify-between"><span>Already paid</span><span>{money(doc.paidAmount)}</span></div>
          {calc.allGone && <div className="text-xs text-orange-700">Everything is returned: the whole {isSale ? 'invoice' : 'purchase'} becomes “returned” (shipping included).</div>}
          <div className={`flex justify-between font-semibold ${calc.overpaid > 0.001 ? 'text-orange-700' : ''}`}><span>{isSale ? 'Overpaid — to give back to the customer' : 'Overpaid — the supplier owes you'}</span><span>{money(calc.overpaid)}</span></div>
        </div>

        {calc.overpaid > 0.001 && (
          <div className="grid items-end gap-3 rounded-xl bg-orange-50 p-4 sm:grid-cols-4">
            <label className="flex items-center gap-2 sm:col-span-4"><input type="checkbox" checked={refundNow} onChange={(e) => setRefundNow(e.target.checked)} /> {isSale ? 'Give the money back now' : 'The supplier gives the money back now'}</label>
            {refundNow && (<>
              <div className="sm:col-span-2"><Field label="Refund amount"><input type="number" step="any" className="input" value={refundAmount ?? calc.overpaid.toFixed(2)} onChange={(e) => setRefundAmount(e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Method"><select className="input" value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">Cash</option><option value="whish">Whish</option></select></Field></div>
            </>)}
          </div>
        )}

        <ErrorText msg={error} />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={!calc.anyReturned || busy} onClick={submit}>{busy ? 'Saving…' : 'Confirm return'}</button>
        </div>
      </div>
    </Modal>
  );
}
