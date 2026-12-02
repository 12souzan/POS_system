import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { CrudService, ListQuery } from '../common/crud.service';
import { makeReference, num, paymentStatus, round2, round3 } from '../common/helpers';
import { lastPrices } from '../common/pricing';
import { returnItems } from '../common/item-returns';
import { addPayment, addRefund, removePayment, updatePayment, uniquePaymentRef } from '../common/payments';
import { ItemReturn } from '../database/item-return.entity';
import { Payment } from '../database/payment.entity';
import { Customer } from '../partners/partners.entities';
import { Product } from '../products/product.entities';
import { Sale, SaleItem } from './sales.entities';

@Injectable()
export class SalesService extends CrudService<Sale> {
  constructor(@InjectRepository(Sale) repo: Repository<Sale>, private ds: DataSource) {
    super(repo, ['referenceNo'], ['customer']);
  }

  /** ?customerId= ; ?status=unpaid (not paid, not draft, not returned) */
  async findAll(q: ListQuery & { customerId?: string; status?: string }) {
    const page = Math.max(parseInt(q.page) || 1, 1);
    const limit = q.all ? 5000 : Math.min(parseInt(q.limit) || 20, 200);
    const qb = this.repo.createQueryBuilder('e').leftJoinAndSelect('e.customer', 'customer').where('1=1');
    if (q.search) qb.andWhere('(e.referenceNo ILIKE :s OR customer.name ILIKE :s)', { s: `%${q.search}%` });
    if (q.customerId) qb.andWhere('e.customerId = :c', { c: +q.customerId });
    if (q.status === 'unpaid') qb.andWhere("e.paymentStatus <> 'paid' AND e.saleStatus NOT IN ('draft','returned')");
    qb.orderBy('e.id', 'DESC').skip((page - 1) * limit).take(limit);
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async findOne(id: number) {
    const sale = await this.repo.findOne({ where: { id }, relations: ['items', 'items.product', 'items.product.unit', 'customer', 'user'] });
    if (!sale) throw new NotFoundException('Sale not found');
    const payments = await this.ds.getRepository(Payment).find({ where: { saleId: id }, order: { createdAt: 'ASC', id: 'ASC' } });
    const returns = await this.ds.getRepository(ItemReturn).find({ where: { saleId: id }, relations: ['product'], order: { id: 'ASC' } });
    return { ...sale, payments, returns };
  }

  async create(dto: any, userId?: number) {
    if (!dto.items?.length) throw new BadRequestException('Add at least one product');
    const status = dto.saleStatus ?? 'completed';
    const id = await this.ds.transaction((m) => this.build(m, dto, userId, status, true));
    return this.findOne(id);
  }

  /** Shared by POS and CSV import. */
  private async build(m: EntityManager, dto: any, userId: number | undefined, status: string, moveStock: boolean, extra: { createdAt?: Date; referenceNo?: string } = {}) {
    const ids = dto.items.map((i: any) => +i.productId);
    const products = await m.find(Product, { where: { id: In(ids) } });
    const pmap = new Map(products.map((p) => [p.id, p]));
    const last = dto.customerId ? await lastPrices(m, +dto.customerId, ids) : [];
    const smap = new Map<number, number>(last.map((x: any) => [x.productId, x.price]));

    let totalPrice = 0;
    const items = dto.items.map((i: any) => {
      const p = pmap.get(+i.productId);
      if (!p) throw new NotFoundException(`Product ${i.productId} not found`);
      const qty = Number(i.qty); // decimals allowed (2.5 metres)
      if (!(qty > 0)) throw new BadRequestException(`Invalid quantity for ${p.name}`);
      const price = i.unitPrice != null && i.unitPrice !== '' ? Number(i.unitPrice) : (smap.get(p.id) ?? p.price); // per 1 unit
      const discount = Number(i.discount || 0);
      const total = price * qty - discount;
      totalPrice += total;
      return m.create(SaleItem, { productId: p.id, qty, unitPrice: price, discount: round2(discount), total: round2(total) });
    });

    const orderDiscount = Number(dto.orderDiscount || 0), shippingCost = Number(dto.shippingCost || 0);
    const grandTotal = round2(totalPrice - orderDiscount + shippingCost);
    const payAmount = Number(dto.payment?.amount || 0);
    const paid = Math.min(payAmount, grandTotal);

    const sale = await m.save(Sale, m.create(Sale, {
      referenceNo: extra.referenceNo ?? (await this.uniqueRef(m)), userId, customerId: dto.customerId || null,
      totalPrice: round2(totalPrice), orderDiscount, shippingCost, grandTotal, paidAmount: round2(paid),
      saleStatus: status, paymentStatus: paymentStatus(paid, grandTotal), note: dto.note, items,
      ...(extra.createdAt ? { createdAt: extra.createdAt } : {}),
    }));
    if (moveStock && status === 'completed') await this.moveStock(m, products, items, -1);
    if (payAmount > 0) {
      await m.save(Payment, m.create(Payment, {
        referenceNo: await uniquePaymentRef(m, 'spr'), saleId: sale.id, userId, amount: round2(paid),
        change: round2(Math.max(payAmount - grandTotal, 0)), method: dto.payment.method ?? 'cash', note: dto.payment.note,
        ...(extra.createdAt ? { createdAt: extra.createdAt } : {}),
      }));
    }
    return sale.id;
  }

  async addPayment(id: number, dto: any, userId?: number) { await this.ds.transaction((m) => addPayment(m, 'sale', id, dto, userId)); return this.findOne(id); }
  async updatePayment(id: number, pid: number, dto: any) { await this.ds.transaction((m) => updatePayment(m, 'sale', id, pid, dto)); return this.findOne(id); }
  async removePayment(id: number, pid: number) { await this.ds.transaction((m) => removePayment(m, 'sale', id, pid)); return this.findOne(id); }

  /** Partial return: some items (and quantities) of this invoice come back. See common/item-returns.ts for the logic. */
  async returnItems(id: number, dto: any, userId?: number) { await this.ds.transaction((m) => returnItems(m, 'sale', id, dto, userId)); return this.findOne(id); }
  /** Give money back to the customer when he paid more than the (reduced) invoice total. */
  async refund(id: number, dto: any, userId?: number) { await this.ds.transaction((m) => addRefund(m, 'sale', id, Number(dto.amount), dto.method, dto.note || 'Refund', userId)); return this.findOne(id); }

  /** Customer cancels / returns the sale: stock goes back, the invoice is marked "returned". */
  async cancel(id: number, note?: string) {
    await this.ds.transaction(async (m) => {
      const sale = await m.findOne(Sale, { where: { id }, relations: ['items'] });
      if (!sale) throw new NotFoundException('Sale not found');
      if (sale.saleStatus === 'returned') throw new BadRequestException('Already returned');
      if (sale.saleStatus === 'completed') {
        const products = await m.find(Product, { where: { id: In(sale.items.map((i) => i.productId)) } });
        await this.moveStock(m, products, sale.items, +1);
      }
      sale.saleStatus = 'returned';
      if (note) sale.note = [sale.note, `Returned: ${note}`].filter(Boolean).join('\n');
      await m.save(sale);
    });
    return this.findOne(id);
  }

  async updateNote(id: number, dto: any) {
    await this.findOne(id);
    await this.repo.update(id, { note: dto.note });
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.ds.transaction(async (m) => {
      const sale = await m.findOne(Sale, { where: { id }, relations: ['items'] });
      if (!sale) throw new NotFoundException('Sale not found');
      if (sale.saleStatus === 'completed') {
        const products = await m.find(Product, { where: { id: In(sale.items.map((i) => i.productId)) } });
        await this.moveStock(m, products, sale.items, +1);
      }
      await m.delete(Payment, { saleId: id });
      await m.delete(ItemReturn, { saleId: id });
      await m.delete(Sale, id);
    });
    return { deleted: true };
  }

  /** CSV export: one row per invoice line (same format the import understands). */
  exportLines() {
    return this.ds.query(`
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
  async importRows(rows: any[], adjustStock: boolean, userId?: number) {
    const out = { created: 0, errors: [] as { invoice: string; message: string }[] };
    const groups = new Map<string, any[]>();
    rows.forEach((r, i) => { const k = String(r.invoice || `row${i + 2}`); (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); });
    for (const [invoice, lines] of groups) {
      try {
        await this.ds.transaction(async (m) => {
          const first = lines[0];
          let customerId: number | null = null;
          const cname = String(first.customer ?? '').trim();
          if (cname) {
            const repo = m.getRepository(Customer);
            customerId = (await repo.findOne({ where: { name: cname } }) ?? await repo.save(repo.create({ name: cname }))).id;
          }
          const items: any[] = [];
          for (const l of lines) {
            const p = await m.findOne(Product, { where: { code: String(l.product_code ?? '').trim() } });
            if (!p) throw new Error(`product code "${l.product_code}" not found`);
            items.push({ productId: p.id, qty: num(l.qty), unitPrice: l.unit_price === '' || l.unit_price == null ? undefined : num(l.unit_price), discount: num(l.discount) });
          }
          const d = String(first.date ?? '').trim();
          const createdAt = d ? new Date(d.length <= 10 ? `${d}T12:00:00` : d.replace(' ', 'T')) : undefined;
          if (createdAt && isNaN(createdAt.getTime())) throw new Error(`invalid date "${d}"`);
          const exists = await m.exists(Sale, { where: { referenceNo: invoice } });
          await this.build(m, {
            customerId, items, note: first.note || undefined,
            payment: num(first.paid_amount) > 0 ? { amount: num(first.paid_amount), method: String(first.payment_method || 'cash').toLowerCase() } : undefined,
          }, userId, 'completed', adjustStock, { createdAt, referenceNo: exists || invoice.startsWith('row') ? undefined : invoice });
        });
        out.created++;
      } catch (e: any) { out.errors.push({ invoice, message: e.message }); }
    }
    return out;
  }

  /** dir = -1 deducts stock (sale), +1 restores it. Rows are locked to avoid overselling. */
  private async moveStock(m: EntityManager, products: Product[], items: SaleItem[], dir: 1 | -1) {
    const pmap = new Map(products.map((p) => [p.id, p]));
    for (const it of items) {
      if (!pmap.has(it.productId)) continue;
      const p = await m.findOne(Product, { where: { id: it.productId }, lock: { mode: 'pessimistic_write' } });
      if (dir === -1 && p.qty < it.qty - 1e-9) throw new BadRequestException(`Not enough stock for "${p.name}" (available: ${p.qty})`);
      p.qty = round3(p.qty + dir * it.qty);
      await m.save(p);
    }
  }

  private async uniqueRef(m: EntityManager) {
    let ref = makeReference('sr');
    for (let n = 2; await m.exists(Sale, { where: { referenceNo: ref } }); n++) ref = `${makeReference('sr')}-${n}`;
    return ref;
  }
}
