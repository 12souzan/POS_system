'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import IconBtn from '@/components/IconBtn';
import { Icon } from '@/components/icons';
import Logo from '@/components/Logo';
import { Badge, ErrorText } from '@/components/ui';
import { isUnpaid } from '@/components/DocumentList';
import { api, fdate, money } from '@/lib/api';
import { useSettings } from '@/lib/settings';

/** Everything one customer bought: invoices, what is paid and what is still due. */
export default function CustomerStatement() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { settings } = useSettings();
  const [customer, setCustomer] = useState<any>(null);
  const [sales, setSales] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api(`/customers/${id}`), api(`/sales?customerId=${id}&all=1`)])
      .then(([c, s]) => { setCustomer(c); setSales(s.data.filter((x: any) => !['draft', 'returned'].includes(x.saleStatus))); })
      .catch((e) => setError(e.message));
  }, [id]);
  if (!customer) return <ErrorText msg={error} />;

  const billed = sales.reduce((a, s) => a + s.grandTotal, 0);
  const paid = sales.reduce((a, s) => a + s.paidAmount, 0);
  const due = billed - paid;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex justify-between print:hidden">
        <button className="btn-ghost" onClick={() => router.push('/customers')}><Icon name="back" className="h-4 w-4" /> Customers</button>
        <button className="btn-primary" onClick={() => window.print()}><Icon name="printer" className="h-4 w-4" /> Print statement</button>
      </div>

      <div className="print-area card space-y-5 bg-white p-6">
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3"><Logo size={48} /><div className="font-bold">{settings.companyName}</div></div>
          <div className="text-right">
            <div className="text-lg font-bold">Customer statement</div>
            <div className="text-sm text-slate-500">{fdate(new Date())}</div>
          </div>
        </div>

        <div>
          <div className="text-xl font-semibold">{customer.name}</div>
          <div className="text-sm text-slate-500">{[customer.phoneNumber, customer.email, customer.address, customer.city].filter(Boolean).join(' · ')}</div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          {[['Invoices', String(sales.length), ''], ['Total billed', money(billed), ''], ['Paid', money(paid), ''], ['Still due', money(due), due > 0.001 ? 'text-orange-700' : '']].map(([l, v, c]) => (
            <div key={l} className="rounded-xl border border-slate-200 p-3">
              <div className="text-xs uppercase tracking-wide text-slate-500">{l}</div>
              <div className={`text-xl font-semibold ${c}`}>{v}</div>
            </div>
          ))}
        </div>

        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>{['Date', 'Invoice', 'Total', 'Paid', 'Due', 'Payment', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr>
          </thead>
          <tbody>
            {sales.map((s) => {
              const unpaid = isUnpaid(s);
              return (
                <tr key={s.id} className={`border-b border-slate-100 ${unpaid ? 'bg-orange-50' : ''}`}>
                  <td className={`td border-l-4 ${unpaid ? 'border-orange-400' : 'border-transparent'}`}>{fdate(s.createdAt)}</td>
                  <td className="td font-medium">{s.referenceNo}</td>
                  <td className="td">{money(s.grandTotal)}</td>
                  <td className="td">{money(s.paidAmount)}</td>
                  <td className={`td ${unpaid ? 'font-semibold text-orange-700' : ''}`}>{money(s.grandTotal - s.paidAmount)}</td>
                  <td className="td"><Badge value={s.paymentStatus} /></td>
                  <td className="td print:hidden"><IconBtn icon="printer" label="Print invoice" href={`/sales/${s.id}/invoice`} /></td>
                </tr>
              );
            })}
            {!sales.length && <tr><td colSpan={7} className="td py-8 text-center text-slate-400">No invoices yet</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
