'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import IconBtn from '@/components/IconBtn';
import { Icon } from '@/components/icons';
import { ErrorText, Pager } from '@/components/ui';
import { api, money } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const LIMIT = 15;
export default function Proposals() {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => api(`/proposals?page=${page}&limit=${LIMIT}&search=${encodeURIComponent(search)}`).then((r) => { setRows(r.data); setTotal(r.total); }).catch((e) => setError(e.message)), [page, search]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Proposals</h1>
        <div className="flex gap-2">
          <input className="input !w-56" placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {can('proposals-add') && <Link href="/proposals/new" className="btn-primary"><Icon name="plus" className="h-4 w-4" /> New proposal</Link>}
        </div>
      </div>
      <ErrorText msg={error} />
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50"><tr>{['Date', 'Title', 'Customer / project', 'Lines', 'Total', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="td">{p.date ?? ''}</td><td className="td font-medium">{p.title}</td><td className="td">{p.customerName}</td>
                <td className="td">{p.items?.length ?? 0}</td><td className="td font-semibold">${Number(p.total).toLocaleString()}</td>
                <td className="td"><div className="flex justify-end gap-0.5">
                  <IconBtn icon="printer" label="Open / print" tone="brand" href={`/proposals/${p.id}`} />
                  {can('proposals-edit') && <IconBtn icon="pencil" label="Edit" href={`/proposals/${p.id}/edit`} />}
                  {can('proposals-delete') && <IconBtn icon="trash" label="Delete" tone="red" onClick={() => confirm('Delete this proposal?') && api(`/proposals/${p.id}`, { method: 'DELETE' }).then(load)} />}
                </div></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="td py-10 text-center text-slate-400">No proposals yet — create the first one</td></tr>}
          </tbody>
        </table>
        <Pager page={page} total={total} limit={LIMIT} onChange={setPage} />
      </div>
    </div>
  );
}
