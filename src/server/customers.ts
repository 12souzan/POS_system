import { list, RES } from './crud';
import { db } from './db';

/** Customer list with how many invoices, total billed, paid and still due. */
export async function listCustomers(query: URLSearchParams) {
  const res: any = await list(RES.customers, query);
  const ids = res.data.map((c: any) => c.id);
  if (!ids.length) return res;
  const stats = await db.query(
    `SELECT "customerId" AS id, COUNT(*)::int AS invoices, COALESCE(SUM("grandTotal"),0)::float AS billed, COALESCE(SUM("paidAmount"),0)::float AS paid
     FROM sales WHERE "saleStatus" NOT IN ('draft','returned') AND "customerId" = ANY($1::int[]) GROUP BY "customerId"`, [ids]);
  const map = new Map<number, any>(stats.map((s: any) => [s.id, s]));
  res.data = res.data.map((c: any) => {
    const s = map.get(c.id);
    return { ...c, invoices: s?.invoices ?? 0, billed: s?.billed ?? 0, paid: s?.paid ?? 0, due: Math.round(((s?.billed ?? 0) - (s?.paid ?? 0)) * 100) / 100 };
  });
  return res;
}
