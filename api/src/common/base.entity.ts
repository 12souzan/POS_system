import { Column, CreateDateColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export const decimal = {
  to: (v: number) => v,
  from: (v: string | null) => (v === null || v === undefined ? v : parseFloat(v)),
};

/** numeric(14,2) column that always comes back as a JS number */
export const DecimalColumn = (def = 0) =>
  Column({ type: 'numeric', precision: 14, scale: 2, default: def, transformer: decimal });

export abstract class AppBaseEntity {
  @PrimaryGeneratedColumn() id: number;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
