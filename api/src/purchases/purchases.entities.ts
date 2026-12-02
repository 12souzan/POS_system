import { Column, Entity, ManyToOne, OneToMany } from 'typeorm';
import { AppBaseEntity, DecimalColumn } from '../common/base.entity';
import { Supplier } from '../partners/partners.entities';
import { Product } from '../products/product.entities';
import { User } from '../users/user.entity';

@Entity('purchases')
export class Purchase extends AppBaseEntity {
  @Column({ unique: true }) referenceNo: string;
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' }) user: User;
  @Column({ nullable: true }) userId: number;
  @ManyToOne(() => Supplier, { nullable: true, onDelete: 'SET NULL' }) supplier: Supplier;
  @Column({ nullable: true }) supplierId: number;
  @DecimalColumn() totalCost: number;
  @DecimalColumn() orderDiscount: number;
  @DecimalColumn() shippingCost: number;
  @DecimalColumn() grandTotal: number;
  @DecimalColumn() paidAmount: number;
  @Column({ default: 'received' }) status: string;        // received | ordered | pending | returned
  @Column({ default: 'pending' }) paymentStatus: string;  // pending | partial | paid
  @Column({ type: 'text', nullable: true }) note: string;
  @OneToMany(() => PurchaseItem, (i) => i.purchase, { cascade: true }) items: PurchaseItem[];
}

@Entity('purchase_items')
export class PurchaseItem extends AppBaseEntity {
  @ManyToOne(() => Purchase, (p) => p.items, { onDelete: 'CASCADE' }) purchase: Purchase;
  @Column() purchaseId: number;
  @ManyToOne(() => Product, { onDelete: 'RESTRICT' }) product: Product;
  @Column() productId: number;
  @Column({ type: 'double precision' }) qty: number;            // quantity still kept (after returns)
  @Column({ type: 'double precision', default: 0 }) returnedQty: number; // quantity sent back to the supplier
  @DecimalColumn() unitCost: number;
  @DecimalColumn() discount: number;
  @DecimalColumn() total: number;
}
