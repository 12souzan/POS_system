// npm run db:import -- --yes            (loads db/pos-data.sql)
// npm run db:import -- --yes my.sql     (loads another file made by tools/make_data_sql.py)
// Loads your OLD data (converted from the MySQL dump) into the tables. WARNING: it EMPTIES the tables first.
// Run `npm run db:setup` before (creates the tables) — this script runs it for you if they are missing.
import fs from 'node:fs';
import path from 'node:path';
import { connect } from './_db.mjs';

const args = process.argv.slice(2);
if (!args.includes('--yes')) {
  console.error('This EMPTIES the database and loads the old data. Run again with --yes:  npm run db:import -- --yes');
  process.exit(1);
}
const file = path.resolve(args.find((a) => a !== '--yes') ?? 'db/pos-data.sql');
const c = await connect();
try {
  await c.query(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  await c.query(fs.readFileSync(file, 'utf8'));
  const n = async (t) => (await c.query(`SELECT COUNT(*)::int AS n FROM "${t}"`)).rows[0].n;
  console.log(`✔ imported ${file}`);
  for (const t of ['users', 'customers', 'suppliers', 'products', 'sales', 'purchases', 'payments']) console.log(`  ${t}: ${await n(t)}`);
  console.log('Log in with your OLD account (or run `npm run db:setup` to add the defaults that are missing).');
} catch (e) {
  console.error('✖', e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}
