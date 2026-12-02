import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository, SelectQueryBuilder } from 'typeorm';
import { Brand, Category, Unit } from '../catalog/catalog.entities';
import { num } from '../common/helpers';
import { CrudService, ListQuery } from '../common/crud.service';
import { Product } from './product.entities';

type PQuery = ListQuery & { categoryId?: string; brandId?: string; lowStock?: string };

@Injectable()
export class ProductsService extends CrudService<Product> {
  constructor(@InjectRepository(Product) repo: Repository<Product>) {
    super(repo, ['name', 'code'], ['category', 'brand', 'unit']);
  }

  private filters(qb: SelectQueryBuilder<Product>, q: PQuery) {
    qb.where('1=1');
    if (q.search) qb.andWhere('(e.name ILIKE :s OR e.code ILIKE :s)', { s: `%${q.search}%` });
    if (q.categoryId) qb.andWhere('e.categoryId = :c', { c: +q.categoryId });
    if (q.brandId) qb.andWhere('e.brandId = :b', { b: +q.brandId });
    if (q.lowStock) qb.andWhere('e.alertQuantity IS NOT NULL AND e.qty <= e.alertQuantity');
    return qb;
  }

  /** Page of products + totals of the WHOLE filtered list (sum of cost, sum of price, stock value). */
  async findAll(q: PQuery) {
    const page = Math.max(parseInt(q.page) || 1, 1);
    const limit = q.all ? 5000 : Math.min(parseInt(q.limit) || 20, 200);
    const qb = this.filters(this.repo.createQueryBuilder('e'), q);
    this.relations.forEach((r) => qb.leftJoinAndSelect(`e.${r}`, r));
    qb.orderBy('e.id', 'DESC').skip((page - 1) * limit).take(limit);
    const [data, total] = await qb.getManyAndCount();

    const t = await this.filters(this.repo.createQueryBuilder('e'), q)
      .select('COALESCE(SUM(e.cost),0)', 'sumCost').addSelect('COALESCE(SUM(e.price),0)', 'sumPrice')
      .addSelect('COALESCE(SUM(e.cost * e.qty),0)', 'stockCost').addSelect('COALESCE(SUM(e.price * e.qty),0)', 'stockPrice')
      .getRawOne();
    const totals = { sumCost: +t.sumCost, sumPrice: +t.sumPrice, stockCost: +t.stockCost, stockPrice: +t.stockPrice, count: total };
    return { data, total, page, limit, totals };
  }

  async create(dto: any) { return super.create(this.clean(dto)); }
  async update(id: number, dto: any) {
    const { category, brand, unit, ...data } = dto;
    return super.update(id, this.clean(data));
  }
  private clean(d: any) {
    const out = { ...d };
    ['brandId', 'categoryId', 'unitId'].forEach((k) => { if (out[k] === '' || out[k] === undefined) out[k] = null; });
    return out;
  }

  /** CSV import: creates or updates products by code. Category / brand / unit are matched by name (created if missing). */
  async importRows(rows: any[]) {
    const out = { created: 0, updated: 0, errors: [] as { line: number; message: string }[] };
    const em = this.repo.manager;
    const find = async (E: any, field: string, name: string, make: () => any) => {
      const repo = em.getRepository(E);
      const found: any = await repo.findOne({ where: { [field]: ILike(name.replace(/[%_]/g, '\\$&')) } });
      return found ?? (await repo.save(repo.create(make()))) as any;
    };
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      try {
        const code = String(r.code ?? '').trim(), name = String(r.name ?? '').trim();
        if (!code || !name) throw new Error('"code" and "name" are required');
        const data: any = { name, cost: num(r.cost), price: num(r.price) };
        if (String(r.category ?? '').trim()) data.categoryId = (await find(Category, 'name', String(r.category).trim(), () => ({ name: String(r.category).trim() }))).id;
        if (String(r.brand ?? '').trim()) data.brandId = (await find(Brand, 'title', String(r.brand).trim(), () => ({ title: String(r.brand).trim() }))).id;
        if (String(r.unit ?? '').trim()) {
          const u = String(r.unit).trim();
          data.unitId = (await find(Unit, 'unitName', u, () => ({ unitName: u, unitCode: u.slice(0, 3).toLowerCase() }))).id;
        }
        if (r.qty !== undefined && String(r.qty).trim() !== '') data.qty = num(r.qty);
        if (r.alert_quantity !== undefined && String(r.alert_quantity).trim() !== '') data.alertQuantity = num(r.alert_quantity);
        const existing = await this.repo.findOneBy({ code });
        if (existing) { await this.repo.update(existing.id, data); out.updated++; }
        else { await this.repo.save(this.repo.create({ code, ...data })); out.created++; }
      } catch (e: any) { out.errors.push({ line: i + 2, message: e.message }); }
    }
    return out;
  }
}
