'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import IconBtn from '@/components/IconBtn';
import { Icon } from '@/components/icons';
import Logo from '@/components/Logo';
import { Badge, ErrorText } from '@/components/ui';
import { isUnpaid } from '@/components/DocumentList';
import ResponsiveTable from '@/components/ResponsiveTable';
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
      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <button className="btn-ghost" onClick={() => router.push('/customers')}><Icon name="back" className="h-4 w-4" /> Customers</button>
        <button className="btn-primary" onClick={() => window.print()}><Icon name="printer" className="h-4 w-4" /> Print statement</button>
      </div>

      <div className="print-area card space-y-5 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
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

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Invoices', String(sales.length), ''], ['Total billed', money(billed), ''], ['Paid', money(paid), ''], ['Still due', money(due), due > 0.001 ? 'text-orange-700' : '']].map(([l, v, c]) => (
            <div key={l} className="rounded-xl border border-slate-200 p-3">
              <div className="text-xs uppercase tracking-wide text-slate-500">{l}</div>
              <div className={`text-lg font-semibold sm:text-xl ${c}`}>{v}</div>
            </div>
          ))}
        </div>

        <ResponsiveTable
          rows={sales}
          rowKey={(x) => x.id}
          wrapClassName=""
          bodyClassName=""
          empty="No invoices yet"
          rowClassName={(x) => `border-b border-slate-100 ${isUnpaid(x) ? 'bg-orange-50' : ''}`}
          cardClassName={(x) => (isUnpaid(x) ? 'border-l-4 !border-l-orange-400 bg-orange-50' : '')}
          columns={[
            { key: 'date', header: 'Date', card: 'subtitle', cell: (x) => fdate(x.createdAt),
              cellClassName: (x) => `border-l-4 ${isUnpaid(x) ? 'border-orange-400' : 'border-transparent'}` },
            { key: 'ref', header: 'Invoice', card: 'title', className: 'font-medium', cell: (x) => x.referenceNo },
            { key: 'total', header: 'Total', cell: (x) => money(x.grandTotal) },
            { key: 'paid', header: 'Paid', cell: (x) => money(x.paidAmount) },
            { key: 'due', header: 'Due', cell: (x) => <span className={isUnpaid(x) ? 'font-semibold text-orange-700' : ''}>{money(x.grandTotal - x.paidAmount)}</span> },
            { key: 'payment', header: 'Payment', card: 'badge', cell: (x) => <Badge value={x.paymentStatus} /> },
          ]}
          actions={(x) => <IconBtn icon="printer" label="Print invoice" href={`/sales/${x.id}/invoice`} />}
        />
      </div>
    </div>
  );
}
