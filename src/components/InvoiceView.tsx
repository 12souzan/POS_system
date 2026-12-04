'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, fdate, money } from '@/lib/api';
import { useSettings } from '@/lib/settings';
import { Icon } from './icons';
import Logo from './Logo';
import { ErrorText } from './ui';

/** Printable A4 invoice for a sale or a purchase, with every payment transaction and the remaining balance. */
export default function InvoiceView({ kind }: { kind: 'sales' | 'purchases' }) {
  const isSale = kind === 'sales';
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { settings } = useSettings();
  const [doc, setDoc] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { api(`/${kind}/${id}`).then(setDoc).catch((e) => setError(e.message)); }, [kind, id]);
  if (!doc) return <ErrorText msg={error} />;

  const party = isSale ? doc.customer : doc.supplier;
  const returned = (doc.saleStatus ?? doc.status) === 'returned';
  const due = Math.max(doc.grandTotal - doc.paidAmount, 0);
  const unpaid = due > 0.001 && !returned;
  let running = doc.grandTotal;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap justify-between gap-2 print:hidden">
        <button className="btn-ghost" onClick={() => router.back()}><Icon name="back" className="h-4 w-4" /> Back</button>
        <button className="btn-primary" onClick={() => window.print()}><Icon name="printer" className="h-4 w-4" /> Print invoice</button>
      </div>

      <div className="print-area card relative overflow-hidden bg-white p-4 sm:p-8 print:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
          <div className="flex items-center gap-4">
            <Logo size={72} />
            <div>
              <div className="text-xl font-bold">{settings.companyName}</div>
              {settings.address && <div className="text-sm text-slate-500">{settings.address}</div>}
              {settings.phone && <div className="text-sm text-slate-500">{settings.phone}</div>}
              {settings.email && <div className="text-sm text-slate-500">{settings.email}</div>}
            </div>
          </div>
          <div className="sm:text-right print:text-right">
            <div className="text-2xl font-bold tracking-wide text-slate-800">{isSale ? 'INVOICE' : 'PURCHASE INVOICE'}</div>
            <div className="text-sm text-slate-500">{doc.referenceNo}</div>
            <div className="text-sm text-slate-500">{fdate(doc.createdAt)}</div>
            <div className={`mt-2 inline-block rounded-full px-3 py-0.5 text-xs font-semibold ${returned ? 'bg-slate-200 text-slate-700' : unpaid ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'}`}>
              {returned ? 'RETURNED / CANCELLED' : unpaid ? (doc.paidAmount > 0 ? 'PARTIALLY PAID' : 'UNPAID') : 'PAID'}
            </div>
          </div>
        </div>

        <div className="py-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{isSale ? 'Bill to' : 'Supplier'}</div>
          <div className="text-lg font-semibold">{party?.name ?? (isSale ? 'Walk-in customer' : '—')}</div>
          {party?.phoneNumber && <div className="text-sm text-slate-500">{party.phoneNumber}</div>}
          {party?.address && <div className="text-sm text-slate-500">{party.address}{party.city ? `, ${party.city}` : ''}</div>}
        </div>

        <div className="overflow-x-auto"><table className="w-full min-w-[30rem] text-sm">
          <thead>
            <tr className="border-y border-slate-200 bg-slate-50">
              <th className="th">#</th><th className="th">Product</th><th className="th text-right">Qty</th>
              <th className="th text-right">{isSale ? 'Price' : 'Cost'} / unit</th><th className="th text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {doc.items.map((i: any, n: number) => (
              <tr key={i.id} className="border-b border-slate-100">
                <td className="td">{n + 1}</td><td className="td">{i.product?.name}</td>
                <td className="td text-right">{i.qty} {i.product?.unit?.unitName}{i.returnedQty > 0 && <div className="text-[10px] text-orange-600">{i.returnedQty} returned</div>}</td>
                <td className="td text-right">{money(isSale ? i.unitPrice : i.unitCost)}</td><td className="td text-right">{money(i.total)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>

        <div className="ml-auto mt-4 w-full space-y-1 text-sm sm:w-64 print:w-64">
          <div className="flex justify-between"><span>Subtotal</span><span>{money(isSale ? doc.totalPrice : doc.totalCost)}</span></div>
          {doc.orderDiscount > 0 && <div className="flex justify-between"><span>Discount</span><span>− {money(doc.orderDiscount)}</span></div>}
          {doc.shippingCost > 0 && <div className="flex justify-between"><span>Shipping</span><span>{money(doc.shippingCost)}</span></div>}
          <div className="flex justify-between border-t pt-1 text-base font-bold"><span>Total</span><span>{money(doc.grandTotal)}</span></div>
          <div className="flex justify-between"><span>Paid</span><span>{money(doc.paidAmount)}</span></div>
          {unpaid && <div className="flex justify-between text-base font-bold text-orange-700"><span>Amount due</span><span>{money(due)}</span></div>}
        </div>

        {!!doc.returns?.length && (
          <div className="mt-6 text-sm">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Returned items</div>
            <div className="overflow-x-auto"><table className="w-full min-w-[30rem]">
              <thead><tr className="border-y border-slate-200 bg-slate-50"><th className="th">Date</th><th className="th">Product</th><th className="th text-right">Qty</th><th className="th">Reason</th><th className="th text-right">Value</th></tr></thead>
              <tbody>
                {doc.returns.map((r: any) => (
                  <tr key={r.id} className="border-b border-slate-100"><td className="td">{fdate(r.createdAt)}</td><td className="td">{r.product?.name}</td><td className="td text-right">{r.qty}</td><td className="td text-slate-500">{r.note}</td><td className="td text-right text-orange-700">− {money(r.amount)}</td></tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}

        {!!doc.payments?.length && (
          <div className="mt-6 text-sm">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Payment transactions</div>
            <div className="overflow-x-auto"><table className="w-full min-w-[30rem]">
              <thead><tr className="border-y border-slate-200 bg-slate-50"><th className="th">#</th><th className="th">Date</th><th className="th">Method</th><th className="th">Note</th><th className="th text-right">Paid</th><th className="th text-right">Balance</th></tr></thead>
              <tbody>
                {doc.payments.map((p: any, n: number) => {
                  running = Math.max(running - p.amount, 0); // a refund (negative) raises the balance again
                  return (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="td">{n + 1}</td><td className="td">{fdate(p.createdAt)}</td><td className="td capitalize">{p.method}{p.amount < 0 ? ' (refund)' : ''}</td>
                      <td className="td text-slate-500">{p.note}</td><td className={`td text-right ${p.amount < 0 ? 'text-orange-600' : ''}`}>{p.amount < 0 ? '− ' : ''}{money(Math.abs(p.amount))}</td>
                      <td className={`td text-right ${running > 0.001 ? 'text-orange-700' : 'text-emerald-600'}`}>{money(running)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          </div>
        )}
        {doc.note && <div className="mt-5 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-600"><b>Note:</b> {doc.note}</div>}
        <p className="mt-10 text-center text-xs text-slate-400">Thank you — {settings.companyName}</p>
      </div>
    </div>
  );
}
