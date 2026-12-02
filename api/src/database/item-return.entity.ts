import { Column, Entity, ManyToOne } from 'typeorm';
import { AppBaseEntity, DecimalColumn } from '../common/base.entity';
import { Product } from '../products/product.entities';

/**
 * One row per returned item line (partial return). Plain ids on purpose (no FK to the invoice), the invoice/purchase
 * itself is reduced in place; this table is the history shown on the invoice ("Returned items").
 */
@Entity('item_returns')
export class ItemReturn extends AppBaseEntity {
  @Column({ type: 'int', nullable: true }) saleId: number | null;
  @Column({ type: 'int', nullable: true }) purchaseId: number | null;
  @Column() itemId: number;                       // sale_items.id / purchase_items.id
  @ManyToOne(() => Product, { nullable: true, onDelete: 'SET NULL' }) product: Product;
  @Column({ nullable: true }) productId: number;
  @Column({ type: 'double precision' }) qty: number;
  @DecimalColumn() unitPrice: number;             // price (sales) or cost (purchases) per 1 unit
  @DecimalColumn() amount: number;                // value of this return = what the invoice total went down by
  @Column({ type: 'text', nullable: true }) note: string;
  @Column({ nullable: true }) userId: number;
}
