'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { csvToObjects, downloadCsv } from '@/lib/csv';
import { Icon } from './icons';
import { ErrorText, Modal } from './ui';

/** Generic "choose a CSV → preview → import" dialog. */
export default function ImportModal({ title, endpoint, headers, example, hint, stockOption, onClose, onDone }: {
  title: string; endpoint: string; headers: string[]; example: any[]; hint?: string; stockOption?: boolean;
  onClose: () => void; onDone: () => void;
}) {
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [fileName, setFileName] = useState('');
  const [adjustStock, setAdjustStock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);

  const pick = async (f?: File | null) => {
    if (!f) return;
    setError(''); setResult(null); setFileName(f.name);
    const parsed = csvToObjects(await f.text());
    if (!parsed.length) setError('No data rows found in this file');
    setRows(parsed);
  };
  const run = async () => {
    setBusy(true); setError('');
    try { setResult(await api(endpoint, { method: 'POST', body: { rows, adjustStock } })); onDone(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title={title} onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <p className="text-slate-500">{hint ?? 'Upload a CSV file (Excel: Save as → CSV). The first line must contain the column names.'}</p>
        <button className="btn-ghost" onClick={() => downloadCsv('template.csv', [headers, example])}><Icon name="download" className="h-4 w-4" /> Download template</button>
        <div className="rounded-lg border border-dashed border-slate-300 p-4">
          <input type="file" accept=".csv,text/csv" onChange={(e) => pick(e.target.files?.[0])} />
          {fileName && <div className="mt-1 text-xs text-slate-500">{fileName} — {rows.length} rows</div>}
        </div>
        {stockOption && (
          <label className="flex items-center gap-2"><input type="checkbox" checked={adjustStock} onChange={(e) => setAdjustStock(e.target.checked)} />
            Also reduce the stock of the products sold <span className="text-slate-400">(leave unticked when importing old invoices)</span></label>
        )}
        {!!rows.length && !result && (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-xs">
              <thead className="bg-slate-50"><tr>{Object.keys(rows[0]).map((k) => <th key={k} className="th">{k}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i} className="border-t border-slate-100">{Object.values(r).map((v, j) => <td key={j} className="px-3 py-1.5">{v}</td>)}</tr>)}</tbody>
            </table>
            {rows.length > 5 && <div className="px-3 py-1.5 text-xs text-slate-400">… and {rows.length - 5} more rows</div>}
          </div>
        )}
        <ErrorText msg={error} />
        {result && (
          <div className="space-y-2 rounded-lg bg-emerald-50 p-3 text-emerald-800">
            <div>Created: <b>{result.created}</b>{result.updated !== undefined && <> · Updated: <b>{result.updated}</b></>} · Errors: <b>{result.errors.length}</b></div>
            {!!result.errors.length && (
              <ul className="max-h-40 list-disc overflow-y-auto pl-5 text-orange-700">
                {result.errors.slice(0, 50).map((e: any, i: number) => <li key={i}>{e.line ? `Line ${e.line}` : `Invoice ${e.invoice}`}: {e.message}</li>)}
              </ul>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>{result ? 'Close' : 'Cancel'}</button>
          {!result && <button className="btn-primary" disabled={!rows.length || busy} onClick={run}>{busy ? 'Importing…' : `Import ${rows.length} rows`}</button>}
        </div>
      </div>
    </Modal>
  );
}
