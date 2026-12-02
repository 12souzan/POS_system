import { Column, Entity } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

@Entity('roles')
export class Role extends AppBaseEntity {
  @Column({ unique: true }) name: string;
  @Column({ nullable: true }) description: string;
  /** e.g. ["products-index","sales-add"] or ["*"] for full access */
  @Column({ type: 'jsonb', default: [] }) permissions: string[];
  @Column({ default: true }) isActive: boolean;
}
