import { Column, Entity, ManyToOne } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

@Entity('categories')
export class Category extends AppBaseEntity {
  @Column() name: string;
  @ManyToOne(() => Category, { nullable: true, onDelete: 'SET NULL' }) parent: Category;
  @Column({ nullable: true }) parentId: number;
  @Column({ default: true }) isActive: boolean;
}

@Entity('brands')
export class Brand extends AppBaseEntity {
  @Column() title: string;
  @Column({ default: true }) isActive: boolean;
}

/** Selling units: Piece, Metre, ... Prices are always "per 1 unit"; quantities may be decimal (2.5 m). */
@Entity('units')
export class Unit extends AppBaseEntity {
  @Column() unitCode: string;
  @Column() unitName: string;
  @Column({ default: true }) isActive: boolean;
}

// NOTE: taxes were removed on purpose (the shop does not charge tax).
