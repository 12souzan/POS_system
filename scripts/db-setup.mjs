// npm run db:setup
// Creates the tables (db/schema.sql) and the default data when the tables are empty:
// Admin + Staff roles, the first admin user, "Walk-in Customer", Piece & Metre units, the shop settings row.
// Safe to run again at any time: it never deletes anything.
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { connect } from './_db.mjs';

const c = await connect();
const count = async (t) => +(await c.query(`SELECT COUNT(*)::int AS n FROM "${t}"`)).rows[0].n;
try {
  await c.query(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  console.log('✔ tables ready');

  if ((await count('roles')) === 0) {
    await c.query(`INSERT INTO roles (name, description, permissions) VALUES
      ('Admin', 'Full access', '["*"]'),
      ('Staff', 'Sales and customers only', $1)`,
      [JSON.stringify(['products-index', 'sales-index', 'sales-add', 'customers-index', 'customers-add',
        'category-index', 'brand-index', 'unit-index', 'proposals-index', 'proposals-add'])]);
    console.log('✔ roles Admin / Staff created');
  }
  if ((await count('users')) === 0) {
    const email = process.env.ADMIN_EMAIL ?? 'admin@admin.com';
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD ?? 'admin123', 10);
    await c.query(`INSERT INTO users (name, email, password, "roleId") VALUES ('Administrator', $1, $2, (SELECT id FROM roles WHERE name = 'Admin' LIMIT 1))`, [email, hash]);
    console.log(`✔ admin user created: ${email}`);
  }
  if ((await count('customers')) === 0) {
    await c.query(`INSERT INTO customers (name) VALUES ('Walk-in Customer')`);
    console.log('✔ "Walk-in Customer" created');
  }
  await c.query(`INSERT INTO units ("unitCode","unitName") SELECT 'pc','Piece'
    WHERE NOT EXISTS (SELECT 1 FROM units WHERE lower("unitName") IN ('piece','pc','pcs') OR lower("unitCode") IN ('piece','pc','pcs'))`);
  await c.query(`INSERT INTO units ("unitCode","unitName") SELECT 'm','Metre'
    WHERE NOT EXISTS (SELECT 1 FROM units WHERE lower("unitName") IN ('metre','meter','m') OR lower("unitCode") IN ('metre','meter','m'))`);
  if ((await count('settings')) === 0) {
    await c.query(`INSERT INTO settings ("companyName", phone, email, address) VALUES ('Electra Lebanon', '03054335', 'electralebanon@gmail.com', 'Deir Al Zehrani')`);
  }
  console.log('✔ done');
} catch (e) {
  console.error('✖', e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}
