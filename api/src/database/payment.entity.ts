import { Column, Entity, ManyToOne } from 'typeorm';
import { AppBaseEntity, DecimalColumn } from '../common/base.entity';
import { Purchase } from '../purchases/purchases.entities';
import { Sale } from '../sales/sales.entities';

@Entity('payments')
export class Payment extends AppBaseEntity {
  @Column() referenceNo: string;
  @ManyToOne(() => Sale, { nullable: true, onDelete: 'CASCADE' }) sale: Sale;
  @Column({ nullable: true }) saleId: number;
  @ManyToOne(() => Purchase, { nullable: true, onDelete: 'CASCADE' }) purchase: Purchase;
  @Column({ nullable: true }) purchaseId: number;
  @Column({ nullable: true }) userId: number;
  @DecimalColumn() amount: number;
  @DecimalColumn() change: number;
  @Column({ default: 'cash' }) method: string; // cash | whish
  @Column({ type: 'text', nullable: true }) note: string;
}
