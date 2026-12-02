import { Column, Entity, ManyToOne } from 'typeorm';
import { AppBaseEntity, DecimalColumn } from '../common/base.entity';
import { Brand, Category, Unit } from '../catalog/catalog.entities';

@Entity('products')
export class Product extends AppBaseEntity {
  @Column() name: string;
  @Column({ unique: true }) code: string;
  @ManyToOne(() => Category, { nullable: true, onDelete: 'SET NULL' }) category: Category;
  @Column({ nullable: true }) categoryId: number;
  @ManyToOne(() => Brand, { nullable: true, onDelete: 'SET NULL' }) brand: Brand;
  @Column({ nullable: true }) brandId: number;
  @ManyToOne(() => Unit, { nullable: true, onDelete: 'SET NULL' }) unit: Unit;
  @Column({ nullable: true }) unitId: number;
  @DecimalColumn() cost: number;   // per 1 unit (piece / metre)
  @DecimalColumn() price: number;  // MAIN selling price per 1 unit
  @Column({ type: 'double precision', default: 0 }) qty: number; // stock (single location)
  @Column({ type: 'double precision', nullable: true }) alertQuantity: number;
  @Column({ type: 'text', nullable: true }) image: string;   // /uploads/... url
  @Column({ type: 'text', nullable: true }) details: string; // rich text (HTML)
  @Column({ default: true }) isActive: boolean;
}
