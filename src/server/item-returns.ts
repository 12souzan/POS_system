import { Db, insert, one } from './db';
import { round2, round3 } from './helpers';
import { badRequest, notFound } from './http';
import { addRefund, DocKind, recalc } from './payments';

export interface ReturnDto {
  items: { itemId: number; qty: number }[];
  note?: string;
  /** Give money back now (sales: to the customer, purchases: the supplier gives it back to us). Cannot exceed the overpaid amount. */
  refund?: { amount: number; method?: string } | null;
}

/**
 * PARTIAL RETURN of items inside ONE invoice (sale) or purchase. See docs/item-returns.md.
 *
 * All in one transaction:
 *  1. every returned line gets smaller:   qty -= q,  discount reduced proportionally,  total = unitPrice * qty - discount
 *  2. stock: sale -> products.qty += q (goods come back);  purchase -> products.qty -= q (goods go back to the supplier)
 *  3. the document total is recalculated (order discount shrinks proportionally)
 *  4. one item_returns row per line is written (history)
 *  5. optional money refund = a NEGATIVE payment; paidAmount / paymentStatus are recalculated from all payments
 *  6. when every line is gone the whole document becomes "returned" (total 0, shipping 0)
 */
export async function returnItems(c: Db, kind: DocKind, id: number, dto: ReturnDto, userId?: number) {
  const isSale = kind === 'sale';
  const C = isSale
    ? { table: 'sales', items: 'sale_items', fk: 'saleId', price: 'unitPrice', sub: 'totalPrice', status: 'saleStatus', dir: +1 }
    : { table: 'purchases', items: 'purchase_items', fk: 'purchaseId', price: 'unitCost', sub: 'totalCost', status: 'status', dir: -1 };

  const doc = await one(c, `SELECT * FROM ${C.table} WHERE id = $1 FOR UPDATE`, [id]);
  if (!doc) throw notFound('Document not found');
  const st = doc[C.status];
  if (st === 'returned') throw badRequest('This document was already returned completely');
  if (isSale ? st !== 'completed' : st !== 'received') {
    throw badRequest(isSale ? 'Only completed invoices can have returned items' : 'Receive the purchase first, then return items');
  }
  const wanted = (dto?.items ?? []).filter((i) => Number(i.qty) > 0);
  if (!wanted.length) throw badRequest('Choose at least one item and a quantity to return');

  const items: any[] = await c.query(`SELECT * FROM ${C.items} WHERE "${C.fk}" = $1 ORDER BY id`, [id]);
  const lines = new Map<number, any>(items.map((l) => [l.id, l]));
  const oldSub = Number(doc[C.sub]);
  const oldGrand = Number(doc.grandTotal);
  const ratio = oldSub > 0 ? Number(doc.orderDiscount) / oldSub : 0; // share of the order-level discount
  const history: any[] = [];

  for (const w of wanted) {
    const line = lines.get(+w.itemId);
    if (!line) throw badRequest(`Line ${w.itemId} does not belong to this document`);
    const qn = Number(w.qty);
    if (qn > line.qty + 1e-9) throw badRequest(`Cannot return ${qn}: only ${line.qty} left on this line`);

    const unit = Number(line[C.price]);
    const discShare = line.qty > 0 ? Number(line.discount) * (qn / line.qty) : 0;
    const value = (unit * qn - discShare) * (1 - ratio);

    // stock moves with the goods
    const product = await one(c, 'SELECT id, name, qty FROM products WHERE id = $1 FOR UPDATE', [line.productId]);
    if (product) {
      if (!isSale && product.qty < qn - 1e-9) throw badRequest(`Cannot send back ${qn} of "${product.name}": only ${product.qty} in stock (the rest was sold)`);
      await c.query('UPDATE products SET qty = $1 WHERE id = $2', [round3(product.qty + C.dir * qn), product.id]);
    }

    // the line shrinks
    line.qty = round3(line.qty - qn);
    line.returnedQty = round3((line.returnedQty ?? 0) + qn);
    line.discount = round2(Number(line.discount) - discShare);
    line.total = round2(unit * line.qty - line.discount);
    await c.query(`UPDATE ${C.items} SET qty = $1, "returnedQty" = $2, discount = $3, total = $4 WHERE id = $5`,
      [line.qty, line.returnedQty, line.discount, line.total, line.id]);

    history.push({ [C.fk]: id, itemId: line.id, productId: line.productId, qty: qn, unitPrice: unit, amount: round2(value), note: dto.note || null, userId });
  }

  // new totals
  const allGone = items.every((l) => l.qty <= 1e-9);
  const newSub = allGone ? 0 : round2(items.reduce((a, l) => a + Number(l.total), 0));
  const newDiscount = allGone ? 0 : oldSub > 0 ? round2(ratio * newSub) : Number(doc.orderDiscount);
  const newShipping = allGone ? 0 : Number(doc.shippingCost);
  const newGrand = allGone ? 0 : round2(newSub - newDiscount + newShipping);
  await c.query(
    `UPDATE ${C.table} SET "${C.sub}" = $1, "orderDiscount" = $2, "shippingCost" = $3, "grandTotal" = $4${allGone ? `, "${C.status}" = 'returned'` : ''} WHERE id = $5`,
    [newSub, newDiscount, newShipping, newGrand, id]);

  if (allGone && history.length) { // keep the history amounts adding up to the old total (discount / shipping included)
    const diff = round2(oldGrand - history.reduce((a, h) => a + Number(h.amount), 0));
    if (diff) history[history.length - 1].amount = round2(history[history.length - 1].amount + diff);
  }
  for (const h of history) await insert(c, 'item_returns', h);

  // money back (negative payment) or just re-evaluate paid / due
  const refund = Number(dto.refund?.amount ?? 0);
  if (refund > 0) {
    await addRefund(c, kind, id, refund, dto.refund?.method, `Refund for returned items${dto.note ? `: ${dto.note}` : ''}`, userId);
  } else {
    await recalc(c, kind, id);
  }
}
