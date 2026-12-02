import { Column, Entity, ManyToOne, OneToMany } from 'typeorm';
import { AppBaseEntity, DecimalColumn } from '../common/base.entity';
import { Customer } from '../partners/partners.entities';
import { Product } from '../products/product.entities';
import { User } from '../users/user.entity';

@Entity('sales')
export class Sale extends AppBaseEntity {
  @Column({ unique: true }) referenceNo: string;
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' }) user: User;
  @Column({ nullable: true }) userId: number;
  @ManyToOne(() => Customer, { nullable: true, onDelete: 'SET NULL' }) customer: Customer;
  @Column({ nullable: true }) customerId: number;
  @DecimalColumn() totalPrice: number;     // sum of the lines
  @DecimalColumn() orderDiscount: number;
  @DecimalColumn() shippingCost: number;
  @DecimalColumn() grandTotal: number;
  @DecimalColumn() paidAmount: number;
  @Column({ default: 'completed' }) saleStatus: string;   // completed | draft | returned
  @Column({ default: 'pending' }) paymentStatus: string;  // pending | partial | paid
  @Column({ type: 'text', nullable: true }) note: string;
  @OneToMany(() => SaleItem, (i) => i.sale, { cascade: true }) items: SaleItem[];
}

@Entity('sale_items')
export class SaleItem extends AppBaseEntity {
  @ManyToOne(() => Sale, (s) => s.items, { onDelete: 'CASCADE' }) sale: Sale;
  @Column() saleId: number;
  @ManyToOne(() => Product, { onDelete: 'RESTRICT' }) product: Product;
  @Column() productId: number;
  @Column({ type: 'double precision' }) qty: number;            // quantity still sold (after returns)
  @Column({ type: 'double precision', default: 0 }) returnedQty: number; // quantity given back by the customer
  @DecimalColumn() unitPrice: number;  // price per 1 unit used for THIS sale
  @DecimalColumn() discount: number;
  @DecimalColumn() total: number;
}
