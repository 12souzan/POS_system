import { Column, Entity } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/*
 * REMOVED on purpose: warehouses, billers, taxes.
 * DISABLED for now (kept for later): customer groups — see git history / README to bring them back.
 */
abstract class Contact extends AppBaseEntity {
  @Column() name: string;
  @Column({ nullable: true }) email: string;
  @Column({ nullable: true }) phoneNumber: string;
  @Column({ nullable: true }) address: string;
  @Column({ nullable: true }) city: string;
  @Column({ default: true }) isActive: boolean;
}

@Entity('customers')
export class Customer extends Contact {}

@Entity('suppliers')
export class Supplier extends Contact {}
