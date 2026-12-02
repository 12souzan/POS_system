import { DataSource } from 'typeorm';
import { Unit } from '../catalog/catalog.entities';

/** The shop sells by Piece and by Metre. Creates them when missing. */
export async function ensureUnits(ds: DataSource) {
  const repo = ds.getRepository(Unit);
  const units = await repo.find();
  const has = (...names: string[]) => units.some((u) => names.includes(u.unitName.toLowerCase()) || names.includes(u.unitCode.toLowerCase()));
  if (!has('piece', 'pc', 'pcs')) await repo.save(repo.create({ unitCode: 'pc', unitName: 'Piece' }));
  if (!has('metre', 'meter', 'm')) await repo.save(repo.create({ unitCode: 'm', unitName: 'Metre' }));
}
