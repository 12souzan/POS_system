import { db, Db, insert, one, tx } from './db';
import { paymentStatus, round2, round3 } from './helpers';
import { badRequest, notFound, paging } from './http';
import { returnItems } from './item-returns';
import { addPayment, addRefund, removePayment, uniqueRef, updatePayment } from './payments';

/** ?search= ?status=unpaid -> purchases that still have a due amount (not paid, not returned) */
export async function listPurchases(query: URLSearchParams) {
  const { page, limit, offset } = paging(query, 5000);
  const params: any[] = [];
  const where: string[] = [];
  const s = query.get('search');
  if (s) { params.push(`%${s}%`); where.push(`(e."referenceNo" ILIKE $1 OR su.name ILIKE $1)`); }
  if (query.get('status') === 'unpaid') where.push(`e."paymentStatus" <> 'paid' AND e.status <> 'returned'`);
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const from = `FROM purchases e LEFT JOIN suppliers su ON su.id = e."supplierId" ${w}`;
  const data = await db.query(`SELECT e.*, row_to_json(su) AS supplier ${from} ORDER BY e.id DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const total = (await db.query(`SELECT COUNT(*)::int AS n ${from}`, params))[0].n;
  return { data, total, page, limit };
}

export async function getPurchase(id: number, c: Db = db) {
  const p = await one(c, `
    SELECT e.*, row_to_json(su) AS supplier,
           CASE WHEN u.id IS NULL THEN NULL ELSE json_build_object('id', u.id, 'name', u.name, 'email', u.email) END AS "user"
    FROM purchases e LEFT JOIN suppliers su ON su.id = e."supplierId" LEFT JOIN users u ON u.id = e."userId" WHERE e.id = $1`, [id]);
  if (!p) throw notFound('Purchase not found');
  p.items = await c.query(`
    SELECT pi.*, to_jsonb(pr) || jsonb_build_object('unit', to_jsonb(un)) AS product
    FROM purchase_items pi LEFT JOIN products pr ON pr.id = pi."productId" LEFT JOIN units un ON un.id = pr."unitId"
    WHERE pi."purchaseId" = $1 ORDER BY pi.id`, [id]);
  p.payments = await c.query(`SELECT * FROM payments WHERE "purchaseId" = $1 ORDER BY "createdAt", id`, [id]);
  p.returns = await c.query(`SELECT r.*, row_to_json(pr) AS product FROM item_returns r LEFT JOIN products pr ON pr.id = r."productId" WHERE r."purchaseId" = $1 ORDER BY r.id`, [id]);
  return p;
}

/** dir +1 adds the goods to stock, -1 removes them (check = refuse when part of it was already sold). */
async function addStock(c: Db, items: { productId: number; qty: number }[], dir: 1 | -1, check = false) {
  for (const it of items) {
    const p = await one(c, 'SELECT id, name, qty FROM products WHERE id = $1 FOR UPDATE', [it.productId]);
    if (!p) continue;
    if (check && p.qty < it.qty - 1e-9) throw badRequest(`Cannot remove "${p.name}" from stock: only ${p.qty} left (part of it was already sold)`);
    await c.query('UPDATE products SET qty = $1 WHERE id = $2', [round3(p.qty + dir * it.qty), p.id]);
  }
}

export async function createPurchase(dto: any, userId?: number) {
  if (!dto?.items?.length) throw badRequest('Add at least one product');
  const status = dto.status ?? 'received';
  const id = await tx(async (c) => {
    const ids: number[] = dto.items.map((i: any) => Number(i.productId));
    if (ids.some((x) => !Number.isInteger(x))) throw badRequest('Invalid product');
    const products = await c.query('SELECT * FROM products WHERE id = ANY($1::int[])', [ids]);
    const pmap = new Map<number, any>(products.map((p) => [p.id, p]));
    let totalCost = 0;
    const items = dto.items.map((i: any) => {
      const p = pmap.get(+i.productId);
      if (!p) throw notFound(`Product ${i.productId} not found`);
      const qty = Number(i.qty);
      if (!(qty > 0)) throw badRequest(`Invalid quantity for ${p.name}`);
      const unitCost = i.unitCost != null && i.unitCost !== '' ? Number(i.unitCost) : p.cost; // per 1 unit
      const discount = Number(i.discount || 0);
      const total = unitCost * qty - discount;
      totalCost += total;
      return { productId: p.id, qty, unitCost, discount: round2(discount), total: round2(total) };
    });
    const orderDiscount = Number(dto.orderDiscount || 0), shippingCost = Number(dto.shippingCost || 0);
    const grandTotal = round2(totalCost - orderDiscount + shippingCost);
    const payAmount = Number(dto.payment?.amount || 0);
    const paid = Math.min(payAmount, grandTotal);

    const purchase = await insert(c, 'purchases', {
      referenceNo: await uniqueRef(c, 'purchases', 'pr'), userId, supplierId: dto.supplierId || null,
      totalCost: round2(totalCost), orderDiscount, shippingCost, grandTotal, paidAmount: round2(Math.max(paid, 0)), status,
      paymentStatus: paymentStatus(paid, grandTotal), note: dto.note ?? null,
    });
    for (const it of items) await insert(c, 'purchase_items', { ...it, purchaseId: purchase.id });
    if (status === 'received') await addStock(c, items, +1);
    if (payAmount > 0 && paid > 0) {
      await insert(c, 'payments', {
        referenceNo: await uniqueRef(c, 'payments', 'ppr'), purchaseId: purchase.id, userId, amount: round2(paid),
        change: round2(Math.max(payAmount - grandTotal, 0)), method: dto.payment.method || 'cash', note: dto.payment.note ?? null,
      });
    }
    return purchase.id as number;
  });
  return getPurchase(id);
}

/** Edit the purchase header (supplier / note). Money changes go through payments. */
export async function updatePurchase(id: number, dto: any) {
  await getPurchase(id);
  if (dto.note !== undefined) await db.query('UPDATE purchases SET note = $1 WHERE id = $2', [dto.note, id]);
  if (dto.supplierId !== undefined) await db.query('UPDATE purchases SET "supplierId" = $1 WHERE id = $2', [dto.supplierId || null, id]);
  return getPurchase(id);
}

export async function receivePurchase(id: number) {
  await tx(async (c) => {
    const p = await one(c, 'SELECT * FROM purchases WHERE id = $1 FOR UPDATE', [id]);
    if (!p) throw notFound('Purchase not found');
    if (p.status !== 'ordered' && p.status !== 'pending') throw badRequest('Only ordered/pending purchases can be received');
    await addStock(c, await c.query('SELECT * FROM purchase_items WHERE "purchaseId" = $1', [id]), +1);
    await c.query(`UPDATE purchases SET status = 'received' WHERE id = $1`, [id]);
  });
  return getPurchase(id);
}

export const purchasePayment = {
  add: async (id: number, dto: any, userId?: number) => { await tx((c) => addPayment(c, 'purchase', id, dto, userId)); return getPurchase(id); },
  update: async (id: number, pid: number, dto: any) => { await tx((c) => updatePayment(c, 'purchase', id, pid, dto)); return getPurchase(id); },
  remove: async (id: number, pid: number) => { await tx((c) => removePayment(c, 'purchase', id, pid)); return getPurchase(id); },
};

/** Partial return: some items of this purchase go back to the supplier (stock goes down). */
export async function returnPurchaseItems(id: number, dto: any, userId?: number) {
  await tx((c) => returnItems(c, 'purchase', id, dto, userId));
  return getPurchase(id);
}

/** The supplier gives money back when we paid more than the (reduced) purchase total. */
export async function refundPurchase(id: number, dto: any, userId?: number) {
  await tx((c) => addRefund(c, 'purchase', id, Number(dto.amount), dto.method, dto.note || 'Refund', userId));
  return getPurchase(id);
}

/** Purchase cancelled / goods returned to the supplier: stock is removed, status becomes "returned". */
export async function cancelPurchase(id: number, note?: string) {
  await tx(async (c) => {
    const p = await one(c, 'SELECT * FROM purchases WHERE id = $1 FOR UPDATE', [id]);
    if (!p) throw notFound('Purchase not found');
    if (p.status === 'returned') throw badRequest('Already returned');
    if (p.status === 'received') await addStock(c, await c.query('SELECT * FROM purchase_items WHERE "purchaseId" = $1', [id]), -1, true);
    const newNote = note ? [p.note, `Returned: ${note}`].filter(Boolean).join('\n') : p.note;
    await c.query(`UPDATE purchases SET status = 'returned', note = $1 WHERE id = $2`, [newNote, id]);
  });
  return getPurchase(id);
}

export async function deletePurchase(id: number) {
  await tx(async (c) => {
    const p = await one(c, 'SELECT * FROM purchases WHERE id = $1 FOR UPDATE', [id]);
    if (!p) throw notFound('Purchase not found');
    if (p.status === 'received') await addStock(c, await c.query('SELECT * FROM purchase_items WHERE "purchaseId" = $1', [id]), -1, true);
    await c.query('DELETE FROM payments WHERE "purchaseId" = $1', [id]);
    await c.query('DELETE FROM item_returns WHERE "purchaseId" = $1', [id]);
    await c.query('DELETE FROM purchases WHERE id = $1', [id]);
  });
  return { deleted: true };
}
