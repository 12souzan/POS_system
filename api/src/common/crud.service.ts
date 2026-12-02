import { NotFoundException } from '@nestjs/common';
import { FindOptionsWhere, Repository } from 'typeorm';

export interface ListQuery { page?: string; limit?: string; search?: string; all?: string }

export class CrudService<T extends { id: number }> {
  constructor(
    protected readonly repo: Repository<T>,
    protected readonly searchFields: string[] = ['name'],
    protected readonly relations: string[] = [],
  ) {}

  async findAll(q: ListQuery) {
    const page = Math.max(parseInt(q.page) || 1, 1);
    const limit = q.all ? 1000 : Math.min(parseInt(q.limit) || 20, 200);
    const qb = this.repo.createQueryBuilder('e');
    this.relations.forEach((r) => qb.leftJoinAndSelect(`e.${r}`, r));
    if (q.search && this.searchFields.length) {
      qb.where(this.searchFields.map((f) => `e.${f} ILIKE :s`).join(' OR '), { s: `%${q.search}%` });
    }
    qb.orderBy('e.id', 'DESC').skip((page - 1) * limit).take(limit);
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async findOne(id: number): Promise<T> {
    const row = await this.repo.findOne({ where: { id } as FindOptionsWhere<T>, relations: this.relations });
    if (!row) throw new NotFoundException('Record not found');
    return row;
  }

  create(dto: any) { return this.repo.save(this.repo.create(dto) as any); }

  async update(id: number, dto: any) {
    await this.findOne(id);
    await this.repo.update(id, dto);
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.repo.delete(id);
    return { deleted: true };
  }
}
