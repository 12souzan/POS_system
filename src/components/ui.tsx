'use client';
import { ReactNode } from 'react';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-2 sm:p-4" onClick={onClose}>
      <div className={`card mt-2 w-full sm:mt-10 ${wide ? 'max-w-3xl' : 'max-w-xl'}`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 rounded-t-xl border-b border-slate-200 bg-white px-4 py-3 sm:static sm:px-5">
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="-m-2 p-2 text-2xl leading-none text-slate-400 hover:text-slate-700 sm:text-xl">×</button>
        </div>
        <div className="p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}

/** Coloured status pill. `label` changes the text but keeps the colour of `value` (e.g. value 'paid' + label 'Active'). */
export function Badge({ value, label }: { value: string; label?: string }) {
  const map: Record<string, string> = {
    paid: 'bg-green-100 text-green-700', completed: 'bg-green-100 text-green-700', received: 'bg-green-100 text-green-700',
    partial: 'bg-orange-100 text-orange-700', pending: 'bg-orange-100 text-orange-700', ordered: 'bg-blue-100 text-blue-700',
    draft: 'bg-slate-100 text-slate-600', returned: 'bg-slate-200 text-slate-600',
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${map[value] ?? 'bg-slate-100 text-slate-600'}`}>{label ?? value}</span>;
}

export function Pager({ page, total, limit, onChange }: { page: number; total: number; limit: number; onChange: (p: number) => void }) {
  const pages = Math.max(Math.ceil(total / limit), 1);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-sm text-slate-500">
      <span>{total} records</span>
      <div className="flex items-center gap-2 whitespace-nowrap">
        <button className="btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>Prev</button>
        <span>Page {page} / {pages}</span>
        <button className="btn-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
      </div>
    </div>
  );
}

export function ErrorText({ msg }: { msg: string }) {
  return msg ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{msg}</p> : null;
}
