'use client';
import { useEffect, useState } from 'react';
import { ErrorText, Field, Modal } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PERMISSION_ACTIONS, PERMISSION_MODULES } from '@/lib/resources';

export default function RolesPage() {
  const { can } = useAuth();
  const [roles, setRoles] = useState<any[]>([]);
  const [edit, setEdit] = useState<any | null>(null);
  const [error, setError] = useState('');

  const load = () => api('/roles?all=1').then((r) => setRoles(r.data)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async () => {
    setError('');
    const body = { name: edit.name, description: edit.description, permissions: edit.permissions, isActive: true };
    try {
      await api(edit.id ? `/roles/${edit.id}` : '/roles', { method: edit.id ? 'PATCH' : 'POST', body });
      setEdit(null); load();
    } catch (e: any) { setError(e.message); }
  };
  const remove = async (r: any) => {
    if (!confirm(`Delete role "${r.name}"?`)) return;
    try { await api(`/roles/${r.id}`, { method: 'DELETE' }); load(); } catch (e: any) { alert(e.message); }
  };
  const toggle = (perm: string) => {
    const has = edit.permissions.includes(perm);
    setEdit({ ...edit, permissions: has ? edit.permissions.filter((p: string) => p !== perm) : [...edit.permissions, perm] });
  };
  const full = edit?.permissions.includes('*');

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Roles & permissions</h1>
        {can('roles-add') && <button className="btn-primary" onClick={() => setEdit({ name: '', description: '', permissions: [] })}>+ Add role</button>}
      </div>
      <ErrorText msg={error} />
      <div className="card divide-y divide-slate-100">
        {roles.map((r) => (
          <div key={r.id} className="flex items-center justify-between px-4 py-3">
            <div>
              <div className="font-medium">{r.name}</div>
              <div className="text-xs text-slate-500">{r.permissions.includes('*') ? 'Full access' : `${r.permissions.length} permissions`}</div>
            </div>
            <div className="space-x-3 text-sm">
              {can('roles-edit') && <button className="text-brand-600 hover:underline" onClick={() => setEdit({ ...r })}>Edit</button>}
              {can('roles-delete') && <button className="text-red-600 hover:underline" onClick={() => remove(r)}>Delete</button>}
            </div>
          </div>
        ))}
      </div>

      {edit && (
        <Modal title={edit.id ? 'Edit role' : 'Add role'} onClose={() => setEdit(null)} wide>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label="Description"><input className="input" value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={full} onChange={(e) => setEdit({ ...edit, permissions: e.target.checked ? ['*'] : [] })} /> Full access (all permissions)
            </label>
            {!full && (
              <div className="-mx-4 overflow-x-auto sm:mx-0"><table className="w-full min-w-[26rem] text-sm">
                <thead><tr><th className="th">Module</th>{PERMISSION_ACTIONS.map((a) => <th key={a} className="th text-center">{a}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {PERMISSION_MODULES.map((m) => (
                    <tr key={m}>
                      <td className="td capitalize">{m.replace('_', ' ')}</td>
                      {PERMISSION_ACTIONS.map((a) => (
                        <td key={a} className="td text-center"><input type="checkbox" checked={edit.permissions.includes(`${m}-${a}`)} onChange={() => toggle(`${m}-${a}`)} /></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            <ErrorText msg={error} />
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button>
              <button className="btn-primary" onClick={save}>Save</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
