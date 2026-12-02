import { Column, Entity, ManyToOne } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';
import { Role } from './role.entity';

@Entity('users')
export class User extends AppBaseEntity {
  @Column() name: string;
  @Column({ unique: true }) email: string;
  @Column({ select: false }) password: string;
  @Column({ nullable: true }) phone: string;
  @ManyToOne(() => Role, { nullable: true, eager: true }) role: Role;
  @Column({ nullable: true }) roleId: number;
  @Column({ default: true }) isActive: boolean;
}
