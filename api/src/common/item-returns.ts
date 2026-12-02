import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ItemReturn } from '../database/item-return.entity';
import { Product } from '../products/product.entities';
import { Purchase } from '../purchases/purchases.entities';
import { Sale } from '../sales/sales.entities';
import { round2, round3 } from './helpers';
import { addRefund, DocKind, recalc } from './payments';

export interface ReturnDto {
  items: { itemId: number; qty: number }[];
  note?: string;
  /** Give money back now (sales: to the customer, purchases: the supplier gives it back to us). Cannot exceed the overpaid amount. */
  refund?: { amount: number; method?: string } | null;
}

/**
 * PARTIAL RETURN of items inside ONE invoice (sale) or purchase.
 *
 * What happens, all in one transaction:
 *  1. every returned line gets smaller:   qty -= q,  discount reduced proportionally,  total = unitPrice * qty - discount
 *     (returnedQty remembers how many were returned, so original qty = qty + returnedQty)
 *  2. stock: sale -> products.qty += q (goods come back);  purchase -> products.qty -= q (goods go back to the supplier)
 *  3. the document total is recalculated:
 *        totalPrice = sum(line totals)
 *        orderDiscount = old orderDiscount * (new totalPrice / old totalPrice)   (the order discount shrinks proportionally)
 *        grandTotal = totalPrice - orderDiscount + shipping
 *  4. one ItemReturn row per line is written (history), its amount = value of that line after the order-discount share
 *  5. optional money refund = a NEGATIVE payment; paidAmount / paymentStatus are recalculated from all payments
 *  6. when every line is gone the whole document becomes "returned" (total 0, shipping 0)
 */
export async function returnItems(m: EntityManager, kind: DocKind, id: number, dto: ReturnDto, userId?: number) {
  const isSale = kind === 'sale';
  const C: any = isSale
    ? { Doc: Sale, price: 'unitPrice', sub: 'totalPrice', status: 'saleStatus', dir: +1 }
    : { Doc: Purchase, price: 'unitCost', sub: 'totalCost', status: 'status', dir: -1 };

  const doc: any = await m.findOne(C.Doc, { where: { id }, relations: ['items'] });
  if (!doc) throw new NotFoundException('Document not found');
  const st = doc[C.status];
  if (st === 'returned') throw new BadRequestException('This document was already returned completely');
  if (isSale ? st !== 'completed' : st !== 'received') {
    throw new BadRequestException(isSale ? 'Only completed invoices can have returned items' : 'Receive the purchase first, then return items');
  }
  const wanted = (dto.items ?? []).filter((i) => Number(i.qty) > 0);
  if (!wanted.length) throw new BadRequestException('Choose at least one item and a quantity to return');

  const lines = new Map<number, any>(doc.items.map((l: any) => [l.id, l]));
  const oldSub = Number(doc[C.sub]);
  const oldGrand = Number(doc.grandTotal);
  const ratio = oldSub > 0 ? Number(doc.orderDiscount) / oldSub : 0; // share of the order-level discount
  const history: ItemReturn[] = [];

  for (const w of wanted) {
    const line = lines.get(+w.itemId);
    if (!line) throw new BadRequestException(`Line ${w.itemId} does not belong to this document`);
    const q = Number(w.qty);
    if (q > line.qty + 1e-9) throw new BadRequestException(`Cannot return ${q}: only ${line.qty} left on this line`);

    const unit = Number(line[C.price]);
    const discShare = line.qty > 0 ? Number(line.discount) * (q / line.qty) : 0;
    const value = (unit * q - discShare) * (1 - ratio);

    // stock moves with the goods
    const product = await m.findOne(Product, { where: { id: line.productId }, lock: { mode: 'pessimistic_write' } });
    if (product) {
      if (!isSale && product.qty < q - 1e-9) throw new BadRequestException(`Cannot send back ${q} of "${product.name}": only ${product.qty} in stock (the rest was sold)`);
      product.qty = round3(product.qty + C.dir * q);
      await m.save(product);
    }

    // the line shrinks
    line.qty = round3(line.qty - q);
    line.returnedQty = round3((line.returnedQty ?? 0) + q);
    line.discount = round2(Number(line.discount) - discShare);
    line.total = round2(unit * line.qty - line.discount);
    await m.save(line);

    history.push(m.create(ItemReturn, {
      [isSale ? 'saleId' : 'purchaseId']: id, itemId: line.id, productId: line.productId, qty: q,
      unitPrice: unit, amount: round2(value), note: dto.note || null, userId,
    } as any));
  }

  // new totals
  const allGone = doc.items.every((l: any) => l.qty <= 1e-9);
  const newSub = allGone ? 0 : round2(doc.items.reduce((a: number, l: any) => a + Number(l.total), 0));
  const newDiscount = allGone ? 0 : oldSub > 0 ? round2(ratio * newSub) : Number(doc.orderDiscount);
  const newShipping = allGone ? 0 : Number(doc.shippingCost);
  const newGrand = allGone ? 0 : round2(newSub - newDiscount + newShipping);
  await m.update(C.Doc, id, {
    [C.sub]: newSub, orderDiscount: newDiscount, shippingCost: newShipping, grandTotal: newGrand,
    ...(allGone ? { [C.status]: 'returned' } : {}),
  } as any);
  await m.save(history);
  if (allGone) { // keep the history amounts adding up to the old total (discount / shipping included)
    const diff = round2(oldGrand - history.reduce((a, h) => a + Number(h.amount), 0));
    if (diff && history.length) { history[history.length - 1].amount = round2(Number(history[history.length - 1].amount) + diff); await m.save(history[history.length - 1]); }
  }

  // money back (negative payment) or just re-evaluate paid / due
  const refund = Number(dto.refund?.amount ?? 0);
  if (refund > 0) {
    await addRefund(m, kind, id, refund, dto.refund?.method, `Refund for returned items${dto.note ? `: ${dto.note}` : ''}`, userId);
  } else {
    await recalc(m, kind, id);
  }
}
