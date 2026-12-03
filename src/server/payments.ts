import { Db, insert, one } from './db';
import { makeReference, paymentDate, paymentStatus, round2 } from './helpers';
import { badRequest, notFound } from './http';

export type DocKind = 'sale' | 'purchase';
export const docCfg = (k: DocKind) =>
  k === 'sale'
    ? { table: 'sales', fk: 'saleId', prefix: 'spr', refund: 'srf', label: 'Sale' }
    : { table: 'purchases', fk: 'purchaseId', prefix: 'ppr', refund: 'prf', label: 'Purchase' };

async function findDoc(c: Db, kind: DocKind, id: number, lock = true) {
  const { table } = docCfg(kind);
  const d = await one(c, `SELECT * FROM ${table} WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id]);
  if (!d) throw notFound('Document not found');
  return d;
}

/** A reference that is not used yet: spr-20261203-183905, spr-20261203-183905-2, ... */
export async function uniqueRef(c: Db, table: string, prefix: string) {
  const base = makeReference(prefix);
  let ref = base;
  for (let n = 2; await one(c, `SELECT 1 FROM ${table} WHERE "referenceNo" = $1`, [ref]); n++) ref = `${base}-${n}`;
  return ref;
}

/** Re-computes paidAmount and paymentStatus from the list of payments (the single source of truth). */
export async function recalc(c: Db, kind: DocKind, id: number) {
  const { table, fk } = docCfg(kind);
  const d = await findDoc(c, kind, id);
  const paid = round2((await c.query(`SELECT COALESCE(SUM(amount),0)::float AS s FROM payments WHERE "${fk}" = $1`, [id]))[0].s);
  await c.query(`UPDATE ${table} SET "paidAmount" = $1, "paymentStatus" = $2 WHERE id = $3`, [paid, paymentStatus(paid, d.grandTotal), id]);
}

export async function addPayment(c: Db, kind: DocKind, id: number, dto: any, userId?: number) {
  const { fk, prefix } = docCfg(kind);
  const amount = Number(dto.amount);
  if (!(amount > 0)) throw badRequest('Amount must be greater than 0');
  const d = await findDoc(c, kind, id);
  const due = round2(d.grandTotal - d.paidAmount);
  const applied = Math.min(amount, due);
  if (applied <= 0) throw badRequest('This invoice is already fully paid');
  await insert(c, 'payments', {
    referenceNo: await uniqueRef(c, 'payments', prefix), [fk]: id, userId, amount: round2(applied),
    change: round2(amount - applied), method: dto.method || 'cash', note: dto.note ?? null, createdAt: paymentDate(dto.date),
  });
  await recalc(c, kind, id);
}

export async function updatePayment(c: Db, kind: DocKind, id: number, paymentId: number, dto: any) {
  const { fk } = docCfg(kind);
  const p = await one(c, `SELECT * FROM payments WHERE id = $1 AND "${fk}" = $2`, [paymentId, id]);
  if (!p) throw notFound('Payment not found');
  if (p.amount < 0) throw badRequest('A refund cannot be edited: delete it and register the refund again');
  const d = await findDoc(c, kind, id);
  const others = (await c.query(`SELECT COALESCE(SUM(amount),0)::float AS s FROM payments WHERE "${fk}" = $1 AND id <> $2`, [id, paymentId]))[0].s;
  const amount = dto.amount !== undefined ? Number(dto.amount) : p.amount;
  if (!(amount > 0)) throw badRequest('Amount must be greater than 0');
  if (others + amount > d.grandTotal + 0.001) throw badRequest(`Payments cannot exceed the invoice total (${d.grandTotal})`);
  await c.query(
    `UPDATE payments SET amount = $1, change = 0, method = COALESCE($2, method), note = CASE WHEN $3::boolean THEN $4 ELSE note END,
            "createdAt" = COALESCE($5::timestamp, "createdAt") WHERE id = $6`,
    [round2(amount), dto.method || null, dto.note !== undefined, dto.note ?? null, paymentDate(dto.date) ?? null, paymentId]);
  await recalc(c, kind, id);
}

export async function removePayment(c: Db, kind: DocKind, id: number, paymentId: number) {
  const { fk } = docCfg(kind);
  const p = await one(c, `SELECT id FROM payments WHERE id = $1 AND "${fk}" = $2`, [paymentId, id]);
  if (!p) throw notFound('Payment not found');
  await c.query('DELETE FROM payments WHERE id = $1', [paymentId]);
  await recalc(c, kind, id);
}

/**
 * Money going back: a NEGATIVE payment. For a sale it is cash returned to the customer, for a purchase it is money the
 * supplier gives back. It can never exceed what was overpaid (paidAmount - grandTotal).
 */
export async function addRefund(c: Db, kind: DocKind, id: number, amount: number, method = 'cash', note?: string, userId?: number) {
  const { fk, refund } = docCfg(kind);
  if (!(amount > 0)) throw badRequest('Refund amount must be greater than 0');
  const d = await findDoc(c, kind, id);
  const over = round2(d.paidAmount - d.grandTotal);
  if (amount > over + 0.001) throw badRequest(`A refund cannot exceed the overpaid amount (${over})`);
  await insert(c, 'payments', {
    referenceNo: await uniqueRef(c, 'payments', refund), [fk]: id, userId, amount: -round2(amount), change: 0, method: method || 'cash', note: note ?? null,
  });
  await recalc(c, kind, id);
}
