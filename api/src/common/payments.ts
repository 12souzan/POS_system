import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Payment } from '../database/payment.entity';
import { Purchase } from '../purchases/purchases.entities';
import { Sale } from '../sales/sales.entities';
import { makeReference, paymentStatus, round2 } from './helpers';

export type DocKind = 'sale' | 'purchase';
const cfg = (k: DocKind): { doc: any; fk: 'saleId' | 'purchaseId'; prefix: string } =>
  k === 'sale' ? { doc: Sale, fk: 'saleId', prefix: 'spr' } : { doc: Purchase, fk: 'purchaseId', prefix: 'ppr' };

export async function uniquePaymentRef(m: EntityManager, prefix: string) {
  let ref = makeReference(prefix);
  for (let n = 2; await m.exists(Payment, { where: { referenceNo: ref } }); n++) ref = `${makeReference(prefix)}-${n}`;
  return ref;
}

/** Payment dates come from <input type="date">; a past date is stored at noon of that day. */
function paymentDate(d?: string): Date | undefined {
  if (!d) return undefined;
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return d === iso ? undefined : new Date(`${d}T12:00:00`);
}

/** Re-computes paidAmount and paymentStatus from the list of payments (the single source of truth). */
export async function recalc(m: EntityManager, kind: DocKind, id: number) {
  const { doc, fk } = cfg(kind);
  const d = await m.findOne(doc, { where: { id } });
  if (!d) throw new NotFoundException('Document not found');
  const rows = await m.find(Payment, { where: { [fk]: id } as any });
  d.paidAmount = round2(rows.reduce((a, p) => a + p.amount, 0));
  d.paymentStatus = paymentStatus(d.paidAmount, d.grandTotal);
  await m.save(d);
}

export async function addPayment(m: EntityManager, kind: DocKind, id: number, dto: any, userId?: number) {
  const { doc, fk, prefix } = cfg(kind);
  const amount = Number(dto.amount);
  if (!(amount > 0)) throw new BadRequestException('Amount must be greater than 0');
  const d = await m.findOne(doc, { where: { id } });
  if (!d) throw new NotFoundException('Document not found');
  const due = round2(d.grandTotal - d.paidAmount);
  const applied = Math.min(amount, due);
  if (applied <= 0) throw new BadRequestException('This invoice is already fully paid');
  const createdAt = paymentDate(dto.date);
  await m.save(Payment, m.create(Payment, {
    referenceNo: await uniquePaymentRef(m, prefix), [fk]: id, userId, amount: applied,
    change: round2(amount - applied), method: dto.method ?? 'cash', note: dto.note, ...(createdAt ? { createdAt } : {}),
  } as any));
  await recalc(m, kind, id);
}

export async function updatePayment(m: EntityManager, kind: DocKind, id: number, paymentId: number, dto: any) {
  const { doc, fk } = cfg(kind);
  const p = await m.findOne(Payment, { where: { id: paymentId, [fk]: id } as any });
  if (!p) throw new NotFoundException('Payment not found');
  if (p.amount < 0) throw new BadRequestException('A refund cannot be edited: delete it and register the refund again'); 
  const d = await m.findOne(doc, { where: { id } });
  const others = (await m.find(Payment, { where: { [fk]: id } as any })).filter((x) => x.id !== paymentId).reduce((a, x) => a + x.amount, 0);
  const amount = dto.amount !== undefined ? Number(dto.amount) : p.amount;
  if (!(amount > 0)) throw new BadRequestException('Amount must be greater than 0');
  if (others + amount > d.grandTotal + 0.001) throw new BadRequestException(`Payments cannot exceed the invoice total (${d.grandTotal})`);
  p.amount = round2(amount);
  p.change = 0;
  if (dto.method) p.method = dto.method;
  if (dto.note !== undefined) p.note = dto.note;
  const createdAt = paymentDate(dto.date);
  if (createdAt) p.createdAt = createdAt;
  await m.save(p);
  await recalc(m, kind, id);
}

export async function removePayment(m: EntityManager, kind: DocKind, id: number, paymentId: number) {
  const { fk } = cfg(kind);
  const p = await m.findOne(Payment, { where: { id: paymentId, [fk]: id } as any });
  if (!p) throw new NotFoundException('Payment not found');
  await m.delete(Payment, paymentId);
  await recalc(m, kind, id);
}

/**
 * Money going back: a NEGATIVE payment. For a sale it is cash returned to the customer, for a purchase it is money the
 * supplier gives back. It can never exceed what was overpaid (paidAmount - grandTotal).
 */
export async function addRefund(m: EntityManager, kind: DocKind, id: number, amount: number, method = 'cash', note?: string, userId?: number) {
  const { doc, fk, prefix } = cfg(kind);
  if (!(amount > 0)) throw new BadRequestException('Refund amount must be greater than 0');
  const d = await m.findOne(doc, { where: { id } });
  if (!d) throw new NotFoundException('Document not found');
  const over = round2(d.paidAmount - d.grandTotal);
  if (amount > over + 0.001) throw new BadRequestException(`A refund cannot exceed the overpaid amount (${over})`);
  await m.save(Payment, m.create(Payment, {
    referenceNo: await uniquePaymentRef(m, prefix === 'spr' ? 'srf' : 'prf'), [fk]: id, userId, amount: -round2(amount), change: 0, method, note,
  } as any));
  await recalc(m, kind, id);
}
