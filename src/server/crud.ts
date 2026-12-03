import bcrypt from 'bcryptjs';
import { db, Db, insert, one, q, update } from './db';
import { round2 } from './helpers';
import { badRequest, Ctx, handler, notFound, paging } from './http';

/*
 * Generic list / get / create / update / delete for the simple tables (replaces CrudService + BaseCrudController).
 * Each route.ts only says which resource it is, e.g.  export const { GET, POST } = collection(RES.brands)
 */

type Rel = { as: string; table: string; fk: string };
export type Resource = {
  table: string;
  perm: string;                 // permission module: "brand" -> brand-index / brand-add / ...
  cols: string[];               // columns the client may write
  json?: string[];              // jsonb columns
  hidden?: string[];            // never returned (password)
  search: string[];             // ?search= looks in these columns
  rels?: Rel[];                 // returned as nested objects (like TypeORM relations)
  prepare?: (dto: any, id?: number) => Promise<any> | any;  // clean / validate the body before saving
};

const userCols = ['name', 'email', 'password', 'phone', 'roleId', 'isActive'];
const contactCols = ['name', 'email', 'phoneNumber', 'address', 'city', 'isActive'];

export const RES = {
  categories: { table: 'categories', perm: 'category', cols: ['name', 'parentId', 'isActive'], search: ['name'], rels: [{ as: 'parent', table: 'categories', fk: 'parentId' }] },
  brands: { table: 'brands', perm: 'brand', cols: ['title', 'isActive'], search: ['title'] },
  units: { table: 'units', perm: 'unit', cols: ['unitCode', 'unitName', 'isActive'], search: ['unitCode', 'unitName'] },
  customers: { table: 'customers', perm: 'customers', cols: contactCols, search: ['name', 'email', 'phoneNumber', 'city'] },
  suppliers: { table: 'suppliers', perm: 'suppliers', cols: contactCols, search: ['name', 'email', 'phoneNumber', 'city'] },
  roles: { table: 'roles', perm: 'roles', cols: ['name', 'description', 'permissions', 'isActive'], json: ['permissions'], search: ['name'] },
  users: {
    table: 'users', perm: 'users', cols: userCols, hidden: ['password'], search: ['name', 'email'],
    rels: [{ as: 'role', table: 'roles', fk: 'roleId' }],
    prepare: async (dto: any, id?: number) => {
      const d = { ...dto };
      if (id === undefined) {
        if (!d.password || String(d.password).length < 6) throw badRequest('Password must be at least 6 characters');
        d.password = await bcrypt.hash(String(d.password), 10);
      } else if (d.password) d.password = await bcrypt.hash(String(d.password), 10);
      else delete d.password;
      return d;
    },
  },
  proposals: {
    table: 'proposals', perm: 'proposals', search: ['title', 'customerName'], json: ['items'],
    cols: ['title', 'subtitle', 'intro', 'customerName', 'date', 'companyName', 'tel', 'email', 'thanks', 'items', 'total'],
    prepare: (dto: any) => {
      const d = { ...dto };
      if (Array.isArray(d.items)) {
        d.items = d.items.filter((i: any) => String(i.description ?? '').trim()).map((i: any) => ({
          description: String(i.description).trim(), qty: Number(i.qty) || 0, unitPrice: Number(i.unitPrice) || 0 }));
        d.total = round2(d.items.reduce((a: number, i: any) => a + i.qty * i.unitPrice, 0));
      } else delete d.total;
      if (d.date === '') d.date = null;
      return d;
    },
  },
} satisfies Record<string, Resource>;

// ------------------------------------------------------------------ SQL builders
function selectSql(r: Resource) {
  const cols = r.hidden?.length
    ? ['id', 'createdAt', 'updatedAt', ...r.cols.filter((c) => !r.hidden!.includes(c))].map((c) => `e.${q(c)}`).join(', ')
    : 'e.*';
  const rels = (r.rels ?? []).map((x, i) => `, row_to_json(r${i}) AS ${q(x.as)}`).join('');
  const joins = (r.rels ?? []).map((x, i) => ` LEFT JOIN ${q(x.table)} r${i} ON r${i}.id = e.${q(x.fk)}`).join('');
  return { select: `SELECT ${cols}${rels} FROM ${q(r.table)} e${joins}`, from: `FROM ${q(r.table)} e` };
}

/** Keeps only writable columns; '' becomes null for ids; jsonb columns are serialised. */
function clean(r: Resource, dto: any) {
  const out: Record<string, any> = {};
  for (const c of r.cols) {
    if (!(c in (dto ?? {}))) continue;
    let v = dto[c];
    if (c.endsWith('Id') && (v === '' || v === undefined)) v = null;
    if (r.json?.includes(c) && v !== null && v !== undefined) v = JSON.stringify(v);
    out[c] = v;
  }
  return out;
}

// ------------------------------------------------------------------ operations
export async function list(r: Resource, query: URLSearchParams, c: Db = db) {
  const { page, limit, offset } = paging(query);
  const params: any[] = [];
  let where = '';
  const s = query.get('search');
  if (s && r.search.length) { params.push(`%${s}%`); where = ` WHERE (${r.search.map((f) => `e.${q(f)} ILIKE $1`).join(' OR ')})`; }
  const { select, from } = selectSql(r);
  const data = await c.query(`${select}${where} ORDER BY e.id DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const total = (await c.query(`SELECT COUNT(*)::int AS n ${from}${where}`, params))[0].n;
  return { data, total, page, limit };
}

export async function get(r: Resource, id: number, c: Db = db) {
  const row = await one(c, `${selectSql(r).select} WHERE e.id = $1`, [id]);
  if (!row) throw notFound();
  return row;
}

export async function create(r: Resource, dto: any, c: Db = db) {
  const d = r.prepare ? await r.prepare(dto) : dto;
  const row = await insert(c, r.table, clean(r, d));
  return get(r, row.id, c);
}

export async function patch(r: Resource, id: number, dto: any, c: Db = db) {
  await get(r, id, c);
  const d = r.prepare ? await r.prepare(dto, id) : dto;
  await update(c, r.table, id, clean(r, d));
  return get(r, id, c);
}

export async function remove(r: Resource, id: number, c: Db = db) {
  await get(r, id, c);
  await c.query(`DELETE FROM ${q(r.table)} WHERE id = $1`, [id]);
  return { deleted: true };
}

// ------------------------------------------------------------------ route.ts factories
/** /api/<resource>      GET (list) + POST (create) */
export const collection = (r: Resource, listFn?: (c: Ctx) => Promise<any>) => ({
  GET: handler({ perm: r.perm }, (c) => (listFn ? listFn(c) : list(r, c.query))),
  POST: handler({ perm: r.perm }, async (c) => create(r, await c.body())),
});

/** /api/<resource>/[id] GET + PATCH + DELETE */
export const item = (r: Resource) => ({
  GET: handler({ perm: r.perm }, (c) => get(r, c.id())),
  PATCH: handler({ perm: r.perm }, async (c) => patch(r, c.id(), await c.body())),
  DELETE: handler({ perm: r.perm }, (c) => remove(r, c.id())),
});
