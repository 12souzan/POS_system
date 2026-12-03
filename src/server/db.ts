import { Pool, PoolClient, types } from 'pg';

/*
 * PostgreSQL access for the API routes (replaces TypeORM).
 *   db.query(sql, params)      -> rows
 *   tx(async (c) => { ... })   -> runs everything inside one transaction (rolled back on any error)
 */

// numbers come back as JS numbers (TypeORM's DecimalColumn transformer did this before)
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)) as any); // numeric
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)) as any);  // bigint / COUNT(*)
// "timestamp without time zone" is the shop's LOCAL time: keep it as "2026-12-03T18:39:00" (no UTC shifting)
types.setTypeParser(1114, (v) => (v === null ? null : v.replace(' ', 'T').replace(/(\.\d{3})\d+$/, '$1')) as any);
types.setTypeParser(1082, (v) => v as any); // date -> "2026-12-03"

export const APP_TZ = (process.env.APP_TZ || 'Asia/Beirut').replace(/'/g, '');

export type Db = { query<T = any>(sql: string, params?: any[]): Promise<T[]> };

function makePool() {
  const e = process.env;
  const ssl = e.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;
  const pool = new Pool(
    e.DATABASE_URL
      ? { connectionString: e.DATABASE_URL, ssl, max: 10 }
      : { host: e.DB_HOST ?? 'localhost', port: +(e.DB_PORT ?? 5432), user: e.DB_USER ?? 'pos', password: e.DB_PASSWORD,
          database: e.DB_NAME ?? 'pos', ssl, max: 10 },
  );
  // every connection works in the shop's time zone: now(), ::date, reports by day/month
  pool.on('connect', (c) => { c.query(`SET TIME ZONE '${APP_TZ}'`).catch(() => {}); });
  return pool;
}

// one pool for the whole server (survives hot reload in `next dev`)
const g = globalThis as unknown as { __posPool?: Pool };
export const pool: Pool = g.__posPool ?? (g.__posPool = makePool());

const wrap = (c: Pool | PoolClient): Db => ({
  query: async (sql, params = []) => (await c.query(sql, params)).rows,
});

export const db: Db = wrap(pool);

export async function tx<T>(fn: (c: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(wrap(client));
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** First row or null. */
export async function one<T = any>(c: Db, sql: string, params: any[] = []): Promise<T | null> {
  return ((await c.query<T>(sql, params))[0] ?? null) as T | null;
}

/** Quotes a column name: createdAt -> "createdAt" */
export const q = (col: string) => `"${col.replace(/"/g, '')}"`;

/** INSERT ... RETURNING *. Keys with value undefined are left out (the column DEFAULT is used). */
export async function insert<T = any>(c: Db, table: string, data: Record<string, any>): Promise<T> {
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  const sql = keys.length
    ? `INSERT INTO ${q(table)} (${keys.map(q).join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`
    : `INSERT INTO ${q(table)} DEFAULT VALUES RETURNING *`;
  return (await c.query<T>(sql, keys.map((k) => data[k])))[0];
}

/** UPDATE table SET ... WHERE id = $id. Keys with value undefined are left unchanged. */
export async function update(c: Db, table: string, id: number, data: Record<string, any>) {
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  if (!keys.length) return;
  await c.query(`UPDATE ${q(table)} SET ${keys.map((k, i) => `${q(k)} = $${i + 1}`).join(', ')} WHERE id = $${keys.length + 1}`,
    [...keys.map((k) => data[k]), id]);
}
