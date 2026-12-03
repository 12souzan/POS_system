import { db, insert, one, update } from './db';

const DEFAULT_SETTINGS = { companyName: 'Electra Lebanon', phone: '03054335', email: 'electralebanon@gmail.com', address: 'Deir Al Zehrani' };

/** The single settings row (created with the defaults the first time). */
export async function getSettings() {
  return (await one(db, 'SELECT * FROM settings ORDER BY id LIMIT 1')) ?? insert(db, 'settings', DEFAULT_SETTINGS);
}

export async function updateSettings(dto: any) {
  const s = await getSettings();
  const { companyName, phone, email, address, logo } = dto ?? {};
  await update(db, 'settings', s.id, { companyName: companyName || s.companyName, phone, email, address, logo });
  return getSettings();
}
