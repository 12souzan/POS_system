import { db, Db, insert, one, tx } from './db';
import { num, paymentStatus, round2, round3 } from './helpers';
import { badRequest, HttpError, notFound, paging } from './http';
import { returnItems } from './item-returns';
import { addPayment, addRefund, removePayment, uniqueRef, updatePayment } from './payments';
import { lastPrices } from './pricing';

/** ?search= ?customerId= ?status=unpaid (not paid, not draft, not returned) */
export async function listSales(query: URLSearchParams) {
  const { page, limit, offset } = paging(query, 5000);
  const params: any[] = [];
  const where: string[] = [];
  const s = query.get('search');
  if (s) { params.push(`%${s}%`); where.push(`(e."referenceNo" ILIKE $${params.length} OR c.name ILIKE $${params.length})`); }
  const cid = query.get('customerId');
  if (cid) { params.push(+cid || 0); where.push(`e."customerId" = $${params.length}`); }
  if (query.get('status') === 'unpaid') where.push(`e."paymentStatus" <> 'paid' AND e."saleStatus" NOT IN ('draft','returned')`);
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const from = `FROM sales e LEFT JOIN customers c ON c.id = e."customerId" ${w}`;
  const data = await db.query(`SELECT e.*, row_to_json(c) AS customer ${from} ORDER BY e.id DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const total = (await db.query(`SELECT COUNT(*)::int AS n ${from}`, params))[0].n;
  return { data, total, page, limit };
}

/** One invoice with customer, user, lines (+ product + unit), payments and returned-items history. */
export async function getSale(id: number, c: Db = db) {
  const sale = await one(c, `
    SELECT e.*, row_to_json(c) AS customer,
           CASE WHEN u.id IS NULL THEN NULL ELSE json_build_object('id', u.id, 'name', u.name, 'email', u.email) END AS "user"
    FROM sales e LEFT JOIN customers c ON c.id = e."customerId" LEFT JOIN users u ON u.id = e."userId" WHERE e.id = $1`, [id]);
  if (!sale) throw notFound('Sale not found');
  sale.items = await c.query(`
    SELECT si.*, to_jsonb(p) || jsonb_build_object('unit', to_jsonb(un)) AS product
    FROM sale_items si LEFT JOIN products p ON p.id = si."productId" LEFT JOIN units un ON un.id = p."unitId"
    WHERE si."saleId" = $1 ORDER BY si.id`, [id]);
  sale.payments = await c.query(`SELECT * FROM payments WHERE "saleId" = $1 ORDER BY "createdAt", id`, [id]);
  sale.returns = await c.query(`SELECT r.*, row_to_json(p) AS product FROM item_returns r LEFT JOIN products p ON p.id = r."productId" WHERE r."saleId" = $1 ORDER BY r.id`, [id]);
  return sale;
}

/** dir = -1 deducts stock (sale), +1 restores it. Rows are locked to avoid overselling. */
async function moveStock(c: Db, items: { productId: number; qty: number }[], dir: 1 | -1) {
  for (const it of items) {
    const p = await one(c, 'SELECT id, name, qty FROM products WHERE id = $1 FOR UPDATE', [it.productId]);
    if (!p) continue;
    if (dir === -1 && p.qty < it.qty - 1e-9) throw badRequest(`Not enough stock for "${p.name}" (available: ${p.qty})`);
    await c.query('UPDATE products SET qty = $1 WHERE id = $2', [round3(p.qty + dir * it.qty), p.id]);
  }
}

/** Shared by the POS and the CSV import. Returns the new sale id. */
async function build(c: Db, dto: any, userId: number | undefined, status: string, adjustStock: boolean,
  extra: { createdAt?: string; referenceNo?: string } = {}) {
  const ids: number[] = dto.items.map((i: any) => Number(i.productId));
  if (ids.some((x) => !Number.isInteger(x))) throw badRequest('Invalid product');
  const products = await c.query('SELECT * FROM products WHERE id = ANY($1::int[])', [ids]);
  const pmap = new Map<number, any>(products.map((p) => [p.id, p]));
  const last = dto.customerId ? await lastPrices(c, +dto.customerId, ids) : [];
  const smap = new Map<number, number>(last.map((x) => [x.productId, x.price]));

  let totalPrice = 0;
  const items = dto.items.map((i: any) => {
    const p = pmap.get(+i.productId);
    if (!p) throw notFound(`Product ${i.productId} not found`);
    const qty = Number(i.qty); // decimals allowed (2.5 metres)
    if (!(qty > 0)) throw badRequest(`Invalid quantity for ${p.name}`);
    const price = i.unitPrice != null && i.unitPrice !== '' ? Number(i.unitPrice) : (smap.get(p.id) ?? p.price); // per 1 unit
    const discount = Number(i.discount || 0);
    const total = price * qty - discount;
    totalPrice += total;
    return { productId: p.id, qty, unitPrice: price, discount: round2(discount), total: round2(total) };
  });

  const orderDiscount = Number(dto.orderDiscount || 0), shippingCost = Number(dto.shippingCost || 0);
  const grandTotal = round2(totalPrice - orderDiscount + shippingCost);
  const payAmount = Number(dto.payment?.amount || 0);
  const paid = Math.min(payAmount, grandTotal);

  const sale = await insert(c, 'sales', {
    referenceNo: extra.referenceNo ?? (await uniqueRef(c, 'sales', 'sr')), userId, customerId: dto.customerId || null,
    totalPrice: round2(totalPrice), orderDiscount, shippingCost, grandTotal, paidAmount: round2(Math.max(paid, 0)),
    saleStatus: status, paymentStatus: paymentStatus(paid, grandTotal), note: dto.note ?? null, createdAt: extra.createdAt,
  });
  for (const it of items) await insert(c, 'sale_items', { ...it, saleId: sale.id, createdAt: extra.createdAt });
  if (adjustStock && status === 'completed') await moveStock(c, items, -1);
  if (payAmount > 0 && paid > 0) {
    await insert(c, 'payments', {
      referenceNo: await uniqueRef(c, 'payments', 'spr'), saleId: sale.id, userId, amount: round2(paid),
      change: round2(Math.max(payAmount - grandTotal, 0)), method: dto.payment.method || 'cash', note: dto.payment.note ?? null,
      createdAt: extra.createdAt,
    });
  }
  return sale.id as number;
}

export async function createSale(dto: any, userId?: number) {
  if (!dto?.items?.length) throw badRequest('Add at least one product');
  const id = await tx((c) => build(c, dto, userId, dto.saleStatus ?? 'completed', true));
  return getSale(id);
}

export async function updateNote(id: number, dto: any) {
  await getSale(id);
  await db.query('UPDATE sales SET note = $1 WHERE id = $2', [dto.note ?? null, id]);
  return getSale(id);
}

export const salePayment = {
  add: async (id: number, dto: any, userId?: number) => { await tx((c) => addPayment(c, 'sale', id, dto, userId)); return getSale(id); },
  update: async (id: number, pid: number, dto: any) => { await tx((c) => updatePayment(c, 'sale', id, pid, dto)); return getSale(id); },
  remove: async (id: number, pid: number) => { await tx((c) => removePayment(c, 'sale', id, pid)); return getSale(id); },
};

/** Partial return: some items (and quantities) of this invoice come back. */
export async function returnSaleItems(id: number, dto: any, userId?: number) {
  await tx((c) => returnItems(c, 'sale', id, dto, userId));
  return getSale(id);
}

/** Give money back to the customer when he paid more than the (reduced) invoice total. */
export async function refundSale(id: number, dto: any, userId?: number) {
  await tx((c) => addRefund(c, 'sale', id, Number(dto.amount), dto.method, dto.note || 'Refund', userId));
  return getSale(id);
}

/** Customer cancels / returns the whole sale: stock goes back, the invoice is marked "returned". */
export async function cancelSale(id: number, note?: string) {
  await tx(async (c) => {
    const sale = await one(c, 'SELECT * FROM sales WHERE id = $1 FOR UPDATE', [id]);
    if (!sale) throw notFound('Sale not found');
    if (sale.saleStatus === 'returned') throw badRequest('Already returned');
    if (sale.saleStatus === 'completed') await moveStock(c, await c.query('SELECT * FROM sale_items WHERE "saleId" = $1', [id]), +1);
    const newNote = note ? [sale.note, `Returned: ${note}`].filter(Boolean).join('\n') : sale.note;
    await c.query(`UPDATE sales SET "saleStatus" = 'returned', note = $1 WHERE id = $2`, [newNote, id]);
  });
  return getSale(id);
}

export async function deleteSale(id: number) {
  await tx(async (c) => {
    const sale = await one(c, 'SELECT * FROM sales WHERE id = $1 FOR UPDATE', [id]);
    if (!sale) throw notFound('Sale not found');
    if (sale.saleStatus === 'completed') await moveStock(c, await c.query('SELECT * FROM sale_items WHERE "saleId" = $1', [id]), +1);
    await c.query('DELETE FROM payments WHERE "saleId" = $1', [id]);
    await c.query('DELETE FROM item_returns WHERE "saleId" = $1', [id]);
    await c.query('DELETE FROM sales WHERE id = $1', [id]);
  });
  return { deleted: true };
}

/** CSV export: one row per invoice line (same format the import understands). */
export function exportLines() {
  return db.query(`
    SELECT s."referenceNo" AS invoice, to_char(s."createdAt",'YYYY-MM-DD HH24:MI') AS date, COALESCE(c.name,'') AS customer,
           p.code AS product_code, p.name AS product, si.qty::float AS qty, si."unitPrice"::float AS unit_price, si.discount::float AS discount,
           si.total::float AS line_total, s."paidAmount"::float AS paid_amount, s."grandTotal"::float AS invoice_total,
           COALESCE((SELECT pa.method FROM payments pa WHERE pa."saleId" = s.id ORDER BY pa.id LIMIT 1),'') AS payment_method,
           s."saleStatus" AS status, COALESCE(s.note,'') AS note
    FROM sale_items si JOIN sales s ON s.id = si."saleId" JOIN products p ON p.id = si."productId" LEFT JOIN customers c ON c.id = s."customerId"
    WHERE si.qty > 0
    ORDER BY s.id, si.id`);
}

/** CSV import of invoices: rows with the same "invoice" value become one sale. Stock is NOT changed unless adjustStock is true. */
export async function importSales(rows: any[], adjustStock: boolean, userId?: number) {
  const out = { created: 0, errors: [] as { invoice: string; message: string }[] };
  const groups = new Map<string, any[]>();
  rows.forEach((r, i) => {
    const k = String(r.invoice || `row${i + 2}`);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  });
  for (const [invoice, lines] of groups) {
    try {
      await tx(async (c) => {
        const first = lines[0];
        let customerId: number | null = null;
        const cname = String(first.customer ?? '').trim();
        if (cname) {
          customerId = (await one(c, 'SELECT id FROM customers WHERE name = $1 ORDER BY id LIMIT 1', [cname]))?.id
            ?? (await insert(c, 'customers', { name: cname })).id;
        }
        const items: any[] = [];
        for (const l of lines) {
          const p = await one(c, 'SELECT id FROM products WHERE code = $1', [String(l.product_code ?? '').trim()]);
          if (!p) throw new Error(`product code "${l.product_code}" not found`);
          items.push({ productId: p.id, qty: num(l.qty), unitPrice: l.unit_price === '' || l.unit_price == null ? undefined : num(l.unit_price), discount: num(l.discount) });
        }
        const d = String(first.date ?? '').trim();
        let createdAt: string | undefined;
        if (d) {
          createdAt = d.length <= 10 ? `${d} 12:00:00` : d.replace('T', ' ');
          if (isNaN(new Date(createdAt.replace(' ', 'T')).getTime())) throw new Error(`invalid date "${d}"`);
        }
        const exists = await one(c, 'SELECT 1 FROM sales WHERE "referenceNo" = $1', [invoice]);
        await build(c, {
          customerId, items, note: first.note || undefined,
          payment: num(first.paid_amount) > 0 ? { amount: num(first.paid_amount), method: String(first.payment_method || 'cash').toLowerCase() } : undefined,
        }, userId, 'completed', adjustStock, { createdAt, referenceNo: exists || invoice.startsWith('row') ? undefined : invoice });
      });
      out.created++;
    } catch (e: any) {
      out.errors.push({ invoice, message: e instanceof HttpError || e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}
