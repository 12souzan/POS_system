// Shared by the db:* scripts: reads .env and opens a PostgreSQL connection (same settings as src/server/db.ts).
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

export function loadEnv() {
  for (const f of ['.env', '.env.local']) {
    const file = path.join(process.cwd(), f);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || line.trim().startsWith('#')) continue;
      const v = m[2].replace(/^(['"])(.*)\1$/, '$2');
      if (process.env[m[1]] === undefined) process.env[m[1]] = v;
    }
  }
}

export async function connect() {
  loadEnv();
  const e = process.env;
  const ssl = e.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;
  const client = new pg.Client(e.DATABASE_URL
    ? { connectionString: e.DATABASE_URL, ssl }
    : { host: e.DB_HOST ?? 'localhost', port: +(e.DB_PORT ?? 5432), user: e.DB_USER ?? 'pos', password: e.DB_PASSWORD, database: e.DB_NAME ?? 'pos', ssl });
  await client.connect();
  await client.query(`SET TIME ZONE '${(e.APP_TZ ?? 'Asia/Beirut').replace(/'/g, '')}'`);
  return client;
}
