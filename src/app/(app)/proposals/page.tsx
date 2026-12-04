'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import IconBtn from '@/components/IconBtn';
import { Icon } from '@/components/icons';
import { ErrorText, Pager } from '@/components/ui';
import { api, money } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import ResponsiveTable from '@/components/ResponsiveTable';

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
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <input type="search" className="input min-w-0 flex-1 sm:!w-56 sm:flex-none" placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {can('proposals-add') && <Link href="/proposals/new" className="btn-primary"><Icon name="plus" className="h-4 w-4" /> New proposal</Link>}
        </div>
      </div>
      <ErrorText msg={error} />
      <ResponsiveTable
        rows={rows}
        rowKey={(p) => p.id}
        tableClassName="w-full"
        rowClassName={() => 'hover:bg-slate-50'}
        empty="No proposals yet — create the first one"
        columns={[
          { key: 'date', header: 'Date', card: 'subtitle', cell: (p) => p.date ?? '' },
          { key: 'title', header: 'Title', card: 'title', className: 'font-medium', cell: (p) => p.title },
          { key: 'customer', header: 'Customer / project', card: 'full', cell: (p) => p.customerName || '—' },
          { key: 'lines', header: 'Lines', cell: (p) => p.items?.length ?? 0 },
          { key: 'total', header: 'Total', card: 'badge', className: 'font-semibold', cell: (p) => <span className="font-semibold">${Number(p.total).toLocaleString()}</span> },
        ]}
        actions={(p) => (
          <>
            <IconBtn icon="printer" label="Open / print" tone="brand" href={`/proposals/${p.id}`} />
            {can('proposals-edit') && <IconBtn icon="pencil" label="Edit" href={`/proposals/${p.id}/edit`} />}
            {can('proposals-delete') && <IconBtn icon="trash" label="Delete" tone="red" onClick={() => confirm('Delete this proposal?') && api(`/proposals/${p.id}`, { method: 'DELETE' }).then(load)} />}
          </>
        )}
        after={<Pager page={page} total={total} limit={LIMIT} onChange={setPage} />}
      />
    </div>
  );
}
