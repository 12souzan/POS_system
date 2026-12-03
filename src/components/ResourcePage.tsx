'use client';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { api, imgUrl, uploadImage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { FieldDef, Resource } from '@/lib/resources';
import IconBtn from './IconBtn';
import { Icon } from './icons';
import { RichEditor, sanitizeHtml } from './RichText';
import { ErrorText, Field, Modal, Pager } from './ui';

const LIMIT = 15;

function ImageInput({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async (f?: File | null) => {
    if (!f) return;
    setBusy(true); setErr('');
    try { onChange(await uploadImage(f)); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex items-center gap-4">
      <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-300">
        {value
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={imgUrl(value)} alt="" className="h-full w-full object-cover" />
          : <Icon name="image" className="h-8 w-8" />}
      </div>
      <div className="space-y-1">
        <label className="btn-ghost cursor-pointer"><Icon name="upload" className="h-4 w-4" /> {busy ? 'Uploading…' : value ? 'Change photo' : 'Upload photo'}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} /></label>
        {value && <button type="button" className="block text-sm text-red-600 hover:underline" onClick={() => onChange('')}>Remove photo</button>}
        {err && <div className="text-xs text-red-600">{err}</div>}
      </div>
    </div>
  );
}

function FormModal({ res, row, onClose, onSaved }: { res: Resource; row: any | null; onClose: () => void; onSaved: () => void }) {
  const editing = !!row;
  const fields = res.fields.filter((f) => !(editing && f.createOnly));
  const [form, setForm] = useState<any>(() => {
    const v: any = {};
    fields.forEach((f) => { v[f.key] = row ? (f.type === 'password' ? '' : row[f.key] ?? '') : f.defaultValue ?? (f.type === 'checkbox' ? false : ''); });
    return v;
  });
  const [options, setOptions] = useState<Record<string, { value: any; label: string }[]>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fields.filter((f) => f.from).forEach(async (f) => {
      const r = await api(`${f.from!.path}?all=1`).catch(() => ({ data: [] }));
      setOptions((o) => ({ ...o, [f.key]: r.data.map((x: any) => ({ value: x.id, label: x[f.from!.label ?? 'name'] })) }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError('');
    const body: any = {};
    fields.forEach((f: FieldDef) => {
      let v = form[f.key];
      if (f.type === 'number') v = v === '' ? null : Number(v);
      else if (f.type === 'select' && f.from) v = v === '' ? null : Number(v);
      else if (f.type === 'richtext') v = sanitizeHtml(v ?? '');
      else if (f.type === 'image') v = v || null;
      body[f.key] = v;
    });
    try {
      await api(editing ? `${res.path}/${row.id}` : res.path, { method: editing ? 'PATCH' : 'POST', body });
      onSaved();
    } catch (err: any) { setError(err.message); } finally { setSaving(false); }
  };

  const wide = (f: FieldDef) => f.type === 'textarea' || f.type === 'richtext' || f.type === 'image';
  return (
    <Modal title={`${editing ? 'Edit' : 'Add'} ${res.singular.toLowerCase()}`} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.key} className={wide(f) ? 'sm:col-span-2' : ''}>
              {f.type === 'checkbox' ? (
                <label className="flex items-center gap-2 pt-6 text-sm">
                  <input type="checkbox" checked={!!form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })} /> {f.label}
                </label>
              ) : (
                <Field label={f.label + (f.required ? ' *' : '')}>
                  {f.type === 'select' ? (
                    <select className="input" value={form[f.key] ?? ''} required={f.required} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                      <option value="">— none —</option>
                      {(f.options ?? options[f.key] ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea className="input" rows={3} value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                  ) : f.type === 'richtext' ? (
                    <RichEditor value={form[f.key] ?? ''} onChange={(html) => setForm((s: any) => ({ ...s, [f.key]: html }))} />
                  ) : f.type === 'image' ? (
                    <ImageInput value={form[f.key] ?? ''} onChange={(url) => setForm((s: any) => ({ ...s, [f.key]: url }))} />
                  ) : (
                    <input className="input" type={f.type ?? 'text'} step={f.type === 'number' ? 'any' : undefined}
                      required={f.required && !(editing && f.type === 'password')} value={form[f.key] ?? ''}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                  )}
                </Field>
              )}
            </div>
          ))}
        </div>
        <ErrorText msg={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function ResourcePage({ res, toolbar }: { res: Resource; toolbar?: ReactNode }) {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totals, setTotals] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<{ row: any | null } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await api(`${res.path}?page=${page}&limit=${LIMIT}&search=${encodeURIComponent(search)}`);
      setRows(r.data); setTotal(r.total); setTotals(r.totals ?? null); setError('');
    } catch (e: any) { setError(e.message); }
  }, [res.path, page, search]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const remove = async (row: any) => {
    if (!confirm('Delete this record?')) return;
    try { await api(`${res.path}/${row.id}`, { method: 'DELETE' }); load(); } catch (e: any) { alert(e.message); }
  };

  const tableFields = res.fields.filter((f) => f.table);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{res.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          <input className="input !w-56" placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {can(`${res.perm}-add`) && <button className="btn-primary" onClick={() => setModal({ row: null })}><Icon name="plus" className="h-4 w-4" /> Add {res.singular.toLowerCase()}</button>}
        </div>
      </div>
      <ErrorText msg={error} />
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              {tableFields.map((f) => <th key={f.key} className="th">{f.label}</th>)}
              {res.extraColumns?.map((c) => <th key={c.label} className="th">{c.label}</th>)}
              <th className="th text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                {tableFields.map((f) => <td key={f.key} className="td">{typeof f.table === 'function' ? f.table(r) : r[f.key]}</td>)}
                {res.extraColumns?.map((c) => <td key={c.label} className="td">{c.render(r)}</td>)}
                <td className="td">
                  <div className="flex justify-end gap-0.5">
                    {res.extraActions?.(r).map((a) => <IconBtn key={a.label} href={a.href} icon={a.icon} label={a.label} tone="green" />)}
                    {can(`${res.perm}-edit`) && <IconBtn icon="pencil" label="Edit" tone="brand" onClick={() => setModal({ row: r })} />}
                    {can(`${res.perm}-delete`) && <IconBtn icon="trash" label="Delete" tone="red" onClick={() => remove(r)} />}
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td className="td py-10 text-center text-slate-400" colSpan={99}>No records</td></tr>}
          </tbody>
          {res.footer && totals && <tfoot>{res.footer(totals)}</tfoot>}
        </table>
        <Pager page={page} total={total} limit={LIMIT} onChange={setPage} />
      </div>
      {modal && <FormModal res={res} row={modal.row} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
    </div>
  );
}
