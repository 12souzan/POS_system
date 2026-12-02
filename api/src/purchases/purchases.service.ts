import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { CrudService, ListQuery } from '../common/crud.service';
import { makeReference, paymentStatus, round2, round3 } from '../common/helpers';
import { returnItems } from '../common/item-returns';
import { addPayment, addRefund, removePayment, updatePayment, uniquePaymentRef } from '../common/payments';
import { ItemReturn } from '../database/item-return.entity';
import { Payment } from '../database/payment.entity';
import { Product } from '../products/product.entities';
import { Purchase, PurchaseItem } from './purchases.entities';

@Injectable()
export class PurchasesService extends CrudService<Purchase> {
  constructor(@InjectRepository(Purchase) repo: Repository<Purchase>, private ds: DataSource) {
    super(repo, ['referenceNo'], ['supplier']);
  }

  /** ?status=unpaid -> purchases that still have a due amount (not paid, not returned) */
  async findAll(q: ListQuery & { status?: string }) {
    const page = Math.max(parseInt(q.page) || 1, 1);
    const limit = q.all ? 5000 : Math.min(parseInt(q.limit) || 20, 200);
    const qb = this.repo.createQueryBuilder('e').leftJoinAndSelect('e.supplier', 'supplier').where('1=1');
    if (q.search) qb.andWhere('(e.referenceNo ILIKE :s OR supplier.name ILIKE :s)', { s: `%${q.search}%` });
    if (q.status === 'unpaid') qb.andWhere("e.paymentStatus <> 'paid' AND e.status <> 'returned'");
    qb.orderBy('e.id', 'DESC').skip((page - 1) * limit).take(limit);
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async findOne(id: number) {
    const purchase = await this.repo.findOne({ where: { id }, relations: ['items', 'items.product', 'items.product.unit', 'supplier', 'user'] });
    if (!purchase) throw new NotFoundException('Purchase not found');
    const payments = await this.ds.getRepository(Payment).find({ where: { purchaseId: id }, order: { createdAt: 'ASC', id: 'ASC' } });
    const returns = await this.ds.getRepository(ItemReturn).find({ where: { purchaseId: id }, relations: ['product'], order: { id: 'ASC' } });
    return { ...purchase, payments, returns };
  }

  async create(dto: any, userId?: number) {
    if (!dto.items?.length) throw new BadRequestException('Add at least one product');
    const status = dto.status ?? 'received';
    const id = await this.ds.transaction(async (m) => {
      const products = await m.find(Product, { where: { id: In(dto.items.map((i: any) => +i.productId)) } });
      const pmap = new Map(products.map((p) => [p.id, p]));
      let totalCost = 0;
      const items = dto.items.map((i: any) => {
        const p = pmap.get(+i.productId);
        if (!p) throw new NotFoundException(`Product ${i.productId} not found`);
        const qty = Number(i.qty);
        if (!(qty > 0)) throw new BadRequestException(`Invalid quantity for ${p.name}`);
        const unitCost = i.unitCost != null ? Number(i.unitCost) : p.cost; // per 1 unit
        const discount = Number(i.discount || 0);
        const total = unitCost * qty - discount;
        totalCost += total;
        return m.create(PurchaseItem, { productId: p.id, qty, unitCost, discount: round2(discount), total: round2(total) });
      });
      const orderDiscount = Number(dto.orderDiscount || 0), shippingCost = Number(dto.shippingCost || 0);
      const grandTotal = round2(totalCost - orderDiscount + shippingCost);
      const payAmount = Number(dto.payment?.amount || 0);
      const paid = Math.min(payAmount, grandTotal);

      const purchase = await m.save(Purchase, m.create(Purchase, {
        referenceNo: await this.uniqueRef(m), userId, supplierId: dto.supplierId || null,
        totalCost: round2(totalCost), orderDiscount, shippingCost, grandTotal, paidAmount: round2(paid), status,
        paymentStatus: paymentStatus(paid, grandTotal), note: dto.note, items,
      }));
      if (status === 'received') await this.addStock(m, items, +1);
      if (payAmount > 0) {
        await m.save(Payment, m.create(Payment, {
          referenceNo: await uniquePaymentRef(m, 'ppr'), purchaseId: purchase.id, userId, amount: round2(paid),
          change: round2(Math.max(payAmount - grandTotal, 0)), method: dto.payment.method ?? 'cash', note: dto.payment.note,
        }));
      }
      return purchase.id;
    });
    return this.findOne(id);
  }

  /** Edit the purchase header (supplier / note). Money changes go through payments. */
  async update(id: number, dto: any) {
    const p = await this.findOne(id);
    const patch: any = {};
    if (dto.note !== undefined) patch.note = dto.note;
    if (dto.supplierId !== undefined) patch.supplierId = dto.supplierId || null;
    if (Object.keys(patch).length) await this.repo.update(p.id, patch);
    return this.findOne(id);
  }

  async receive(id: number) {
    await this.ds.transaction(async (m) => {
      const p = await m.findOne(Purchase, { where: { id }, relations: ['items'] });
      if (!p) throw new NotFoundException('Purchase not found');
      if (p.status !== 'ordered' && p.status !== 'pending') throw new BadRequestException('Only ordered/pending purchases can be received');
      await this.addStock(m, p.items, +1);
      p.status = 'received';
      await m.save(p);
    });
    return this.findOne(id);
  }

  async addPayment(id: number, dto: any, userId?: number) { await this.ds.transaction((m) => addPayment(m, 'purchase', id, dto, userId)); return this.findOne(id); }
  async updatePayment(id: number, pid: number, dto: any) { await this.ds.transaction((m) => updatePayment(m, 'purchase', id, pid, dto)); return this.findOne(id); }
  async removePayment(id: number, pid: number) { await this.ds.transaction((m) => removePayment(m, 'purchase', id, pid)); return this.findOne(id); }

  /** Partial return: some items of this purchase go back to the supplier (stock goes down). See common/item-returns.ts. */
  async returnItems(id: number, dto: any, userId?: number) { await this.ds.transaction((m) => returnItems(m, 'purchase', id, dto, userId)); return this.findOne(id); }
  /** The supplier gives money back when we paid more than the (reduced) purchase total. */
  async refund(id: number, dto: any, userId?: number) { await this.ds.transaction((m) => addRefund(m, 'purchase', id, Number(dto.amount), dto.method, dto.note || 'Refund', userId)); return this.findOne(id); }

  /** Purchase cancelled / goods returned to the supplier: stock is removed, status becomes "returned". */
  async cancel(id: number, note?: string) {
    await this.ds.transaction(async (m) => {
      const p = await m.findOne(Purchase, { where: { id }, relations: ['items'] });
      if (!p) throw new NotFoundException('Purchase not found');
      if (p.status === 'returned') throw new BadRequestException('Already returned');
      if (p.status === 'received') await this.addStock(m, p.items, -1, true);
      p.status = 'returned';
      if (note) p.note = [p.note, `Returned: ${note}`].filter(Boolean).join('\n');
      await m.save(p);
    });
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.ds.transaction(async (m) => {
      const p = await m.findOne(Purchase, { where: { id }, relations: ['items'] });
      if (!p) throw new NotFoundException('Purchase not found');
      if (p.status === 'received') await this.addStock(m, p.items, -1, true);
      await m.delete(Payment, { purchaseId: id });
      await m.delete(ItemReturn, { purchaseId: id });
      await m.delete(Purchase, id);
    });
    return { deleted: true };
  }

  private async addStock(m: EntityManager, items: PurchaseItem[], dir: 1 | -1, check = false) {
    for (const it of items) {
      const p = await m.findOne(Product, { where: { id: it.productId }, lock: { mode: 'pessimistic_write' } });
      if (!p) continue;
      if (check && p.qty < it.qty - 1e-9) throw new BadRequestException(`Cannot remove "${p.name}" from stock: only ${p.qty} left (part of it was already sold)`);
      p.qty = round3(p.qty + dir * it.qty);
      await m.save(p);
    }
  }

  private async uniqueRef(m: EntityManager) {
    let ref = makeReference('pr');
    for (let n = 2; await m.exists(Purchase, { where: { referenceNo: ref } }); n++) ref = `${makeReference('pr')}-${n}`;
    return ref;
  }
}
