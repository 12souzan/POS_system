import { db, Db, insert, one, q, update } from './db';
import { num } from './helpers';
import { notFound, paging } from './http';

const COLS = ['name', 'code', 'categoryId', 'brandId', 'unitId', 'cost', 'price', 'qty', 'alertQuantity', 'image', 'details', 'isActive'];

const SELECT = `
  SELECT e.*, row_to_json(c) AS category, row_to_json(b) AS brand, row_to_json(u) AS unit
  FROM products e LEFT JOIN categories c ON c.id = e."categoryId" LEFT JOIN brands b ON b.id = e."brandId" LEFT JOIN units u ON u.id = e."unitId"`;

/** ?search= ?categoryId= ?brandId= ?lowStock=1 */
function filters(query: URLSearchParams) {
  const params: any[] = [];
  const where: string[] = [];
  const s = query.get('search');
  if (s) { params.push(`%${s}%`); where.push(`(e.name ILIKE $${params.length} OR e.code ILIKE $${params.length})`); }
  if (query.get('categoryId')) { params.push(+query.get('categoryId')! || 0); where.push(`e."categoryId" = $${params.length}`); }
  if (query.get('brandId')) { params.push(+query.get('brandId')! || 0); where.push(`e."brandId" = $${params.length}`); }
  if (query.get('lowStock')) where.push(`e."alertQuantity" IS NOT NULL AND e.qty <= e."alertQuantity"`);
  return { where: where.length ? ` WHERE ${where.join(' AND ')}` : '', params };
}

/** Page of products + totals of the WHOLE filtered list (sum of cost, sum of price, stock value). */
export async function listProducts(query: URLSearchParams) {
  const { page, limit, offset } = paging(query, 5000);
  const { where, params } = filters(query);
  const data = await db.query(`${SELECT}${where} ORDER BY e.id DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const t = (await db.query(`
    SELECT COUNT(*)::int AS count, COALESCE(SUM(e.cost),0)::float AS "sumCost", COALESCE(SUM(e.price),0)::float AS "sumPrice",
           COALESCE(SUM(e.cost * e.qty),0)::float AS "stockCost", COALESCE(SUM(e.price * e.qty),0)::float AS "stockPrice"
    FROM products e${where}`, params))[0];
  return { data, total: t.count, page, limit, totals: t };
}

export async function getProduct(id: number, c: Db = db) {
  const p = await one(c, `${SELECT} WHERE e.id = $1`, [id]);
  if (!p) throw notFound();
  return p;
}

function clean(dto: any) {
  const out: Record<string, any> = {};
  for (const k of COLS) if (k in (dto ?? {})) out[k] = dto[k];
  for (const k of ['brandId', 'categoryId', 'unitId']) if (out[k] === '') out[k] = null;
  for (const k of ['cost', 'price', 'qty']) if (k in out) out[k] = num(out[k]); // NOT NULL columns: empty -> 0
  if (out.alertQuantity === '') out.alertQuantity = null;
  return out;
}

export async function createProduct(dto: any) {
  const row = await insert(db, 'products', clean(dto));
  return getProduct(row.id);
}
export async function updateProduct(id: number, dto: any) {
  await getProduct(id);
  await update(db, 'products', id, clean(dto));
  return getProduct(id);
}
export async function deleteProduct(id: number) {
  await getProduct(id);
  await db.query('DELETE FROM products WHERE id = $1', [id]);
  return { deleted: true };
}

/** CSV import: creates or updates products by code. Category / brand / unit are matched by name (created if missing). */
export async function importProducts(rows: any[]) {
  const out = { created: 0, updated: 0, errors: [] as { line: number; message: string }[] };
  const findOrCreate = async (table: string, field: string, name: string, make: Record<string, any>) => {
    const found = await one(db, `SELECT id FROM ${q(table)} WHERE ${q(field)} ILIKE $1 ORDER BY id LIMIT 1`, [name.replace(/[\\%_]/g, '\\$&')]);
    return found ? found.id : (await insert(db, table, make)).id;
  };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    try {
      const code = String(r.code ?? '').trim(), name = String(r.name ?? '').trim();
      if (!code || !name) throw new Error('"code" and "name" are required');
      const data: any = { name, cost: num(r.cost), price: num(r.price) };
      const cat = String(r.category ?? '').trim(), brand = String(r.brand ?? '').trim(), unit = String(r.unit ?? '').trim();
      if (cat) data.categoryId = await findOrCreate('categories', 'name', cat, { name: cat });
      if (brand) data.brandId = await findOrCreate('brands', 'title', brand, { title: brand });
      if (unit) data.unitId = await findOrCreate('units', 'unitName', unit, { unitName: unit, unitCode: unit.slice(0, 3).toLowerCase() });
      if (r.qty !== undefined && String(r.qty).trim() !== '') data.qty = num(r.qty);
      if (r.alert_quantity !== undefined && String(r.alert_quantity).trim() !== '') data.alertQuantity = num(r.alert_quantity);
      const existing = await one(db, 'SELECT id FROM products WHERE code = $1', [code]);
      if (existing) { await update(db, 'products', existing.id, data); out.updated++; }
      else { await insert(db, 'products', { code, ...data }); out.created++; }
    } catch (e: any) { out.errors.push({ line: i + 2, message: e.message }); }
  }
  return out;
}
