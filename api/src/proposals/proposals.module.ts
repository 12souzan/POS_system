import { Controller, Injectable, Module } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Column, Entity, Repository } from 'typeorm';
import { AppBaseEntity, DecimalColumn } from '../common/base.entity';
import { BaseCrudController } from '../common/crud.controller';
import { CrudService } from '../common/crud.service';
import { PermModule } from '../common/decorators';
import { round2 } from '../common/helpers';

export type ProposalItem = { description: string; qty: number; unitPrice: number };

/** A quotation / proposal that can be printed (same layout as the Electra template). */
@Entity('proposals')
export class Proposal extends AppBaseEntity {
  @Column() title: string;
  @Column({ type: 'text', nullable: true }) subtitle: string;
  @Column({ type: 'text', nullable: true }) intro: string;
  @Column({ nullable: true }) customerName: string;
  @Column({ type: 'date', nullable: true }) date: string;
  @Column({ nullable: true }) companyName: string;
  @Column({ nullable: true }) tel: string;
  @Column({ nullable: true }) email: string;
  @Column({ type: 'text', nullable: true }) thanks: string;
  @Column({ type: 'jsonb', default: [] }) items: ProposalItem[];
  @DecimalColumn() total: number;
}

@Injectable()
export class ProposalsService extends CrudService<Proposal> {
  constructor(@InjectRepository(Proposal) r: Repository<Proposal>) { super(r, ['title', 'customerName']); }
  private prep(dto: any) {
    const d = { ...dto };
    if (Array.isArray(d.items)) {
      d.items = d.items.filter((i: any) => String(i.description ?? '').trim()).map((i: any) => ({
        description: String(i.description).trim(), qty: Number(i.qty) || 0, unitPrice: Number(i.unitPrice) || 0 }));
      d.total = round2(d.items.reduce((a: number, i: ProposalItem) => a + i.qty * i.unitPrice, 0));
    }
    delete d.id; delete d.createdAt; delete d.updatedAt;
    if (d.date === '') d.date = null;
    return d;
  }
  create(dto: any) { return super.create(this.prep(dto)); }
  update(id: number, dto: any) { return super.update(id, this.prep(dto)); }
}

@Controller('proposals') @PermModule('proposals')
export class ProposalsController extends BaseCrudController<Proposal> { constructor(s: ProposalsService) { super(s); } }

@Module({ imports: [TypeOrmModule.forFeature([Proposal])], controllers: [ProposalsController], providers: [ProposalsService] })
export class ProposalsModule {}
