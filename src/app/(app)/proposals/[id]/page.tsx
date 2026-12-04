'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import { ErrorText } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const usd = (n: number) => '$' + Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
const ORANGE = '#F39C12';

/** The printable quotation — same layout as the Electra template (orange header, dark grand-total bar). */
export default function ProposalView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useAuth();
  const [p, setP] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { api(`/proposals/${id}`).then(setP).catch((e) => setError(e.message)); }, [id]);
  if (!p) return <ErrorText msg={error} />;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap justify-between gap-2 print:hidden">
        <button className="btn-ghost" onClick={() => router.push('/proposals')}><Icon name="back" className="h-4 w-4" /> Proposals</button>
        <div className="flex flex-wrap gap-2">
          {can('proposals-edit') && <Link href={`/proposals/${id}/edit`} className="btn-ghost"><Icon name="pencil" className="h-4 w-4" /> Edit</Link>}
          <button className="btn-primary" onClick={() => window.print()}><Icon name="printer" className="h-4 w-4" /> Print / save as PDF</button>
        </div>
      </div>

      <div className="print-area card flex flex-col bg-white px-4 py-8 sm:min-h-[1000px] sm:px-10 sm:py-10 print:min-h-[1000px] print:px-10" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
        <div className="flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-proposal.jpg" alt="logo" className="h-44 w-44 object-contain" />
        </div>
        <h1 className="mt-4 text-center text-[22px] font-bold uppercase leading-tight text-slate-800">{p.title}</h1>
        {p.subtitle && <p className="mt-2 text-center text-[11px] text-slate-500">{p.subtitle}</p>}
        {p.customerName && <p className="mt-1 text-center text-xs text-slate-500">Prepared for: <b>{p.customerName}</b>{p.date ? ` — ${p.date}` : ''}</p>}
        {p.intro && <p className="mx-auto mt-5 max-w-xl text-center text-[11px] leading-relaxed text-slate-700">{p.intro}</p>}

        <div className="mt-6 grid grid-cols-2 border border-slate-200 bg-slate-50 text-center text-[11px]">
          <div className="border-r border-slate-200 py-2"><b>Tel:</b> {p.tel}</div>
          <div className="py-2"><b>Email:</b> {p.email}</div>
        </div>

        <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[28rem] border-collapse text-[11px]">
          <thead>
            <tr style={{ backgroundColor: ORANGE }} className="text-white">
              <th className="w-12 border border-slate-200 py-2">No.</th><th className="border border-slate-200 py-2">Description</th>
              <th className="w-16 border border-slate-200 py-2">Qty.</th><th className="w-24 border border-slate-200 py-2">Unit Price</th><th className="w-24 border border-slate-200 py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {p.items.map((i: any, n: number) => (
              <tr key={n} className={n % 2 ? 'bg-slate-50' : 'bg-white'}>
                <td className="border border-slate-200 py-2.5 text-center">{n + 1}</td><td className="border border-slate-200 px-3 py-2.5">{i.description}</td>
                <td className="border border-slate-200 py-2.5 text-center">{i.qty}</td><td className="border border-slate-200 py-2.5 text-center">{usd(i.unitPrice)}</td>
                <td className="border border-slate-200 py-2.5 text-center">{usd(i.qty * i.unitPrice)}</td>
              </tr>
            ))}
            <tr className="bg-[#333] font-bold text-white">
              <td colSpan={4} className="py-2.5 text-center uppercase">Grand Total</td><td className="py-2.5 text-center">{usd(p.total)}</td>
            </tr>
          </tbody>
        </table></div>

        {p.thanks && <p className="mt-8 text-center text-[11px] text-slate-600">{p.thanks}</p>}
        <div className="mt-auto flex items-center justify-between border-t pt-2 text-[9px] text-slate-500" style={{ borderColor: '#E5C158' }}>
          <span>{p.companyName}</span><span>{[p.tel, p.email].filter(Boolean).join(' | ')}</span>
        </div>
      </div>
    </div>
  );
}
