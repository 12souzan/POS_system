import { db } from './db';
import { isDate, today } from './helpers';
import { badRequest } from './http';

const qy = (sql: string, p: any[] = []) => db.query(sql, p);

function range(from?: string | null, to?: string | null): [string, string] {
  const t0 = today();
  return [isDate(from) ? from : t0.slice(0, 8) + '01', isDate(to) ? to : t0];
}

/** Everything that happened on one day: invoices, money received by method, purchases. */
export async function daily(date?: string | null) {
  const d = isDate(date) ? date : today();
  const sales = await qy(`
    SELECT s.id, s."referenceNo", s."createdAt", COALESCE(c.name,'') AS customer, s."grandTotal"::float AS total, s."paidAmount"::float AS paid, s."paymentStatus"
    FROM sales s LEFT JOIN customers c ON c.id = s."customerId" WHERE s."saleStatus"='completed' AND s."createdAt"::date = $1 ORDER BY s.id`, [d]);
  const cost = (await qy(`SELECT COALESCE(SUM(si.qty*p.cost),0)::float AS cost FROM sale_items si JOIN sales s ON s.id=si."saleId" JOIN products p ON p.id=si."productId" WHERE s."saleStatus"='completed' AND s."createdAt"::date=$1`, [d]))[0].cost;
  const received = await qy(`SELECT method, SUM(amount)::float AS amount FROM payments WHERE "saleId" IS NOT NULL AND "createdAt"::date=$1 GROUP BY method ORDER BY method`, [d]);
  const paidOut = await qy(`SELECT method, SUM(amount)::float AS amount FROM payments WHERE "purchaseId" IS NOT NULL AND "createdAt"::date=$1 GROUP BY method ORDER BY method`, [d]);
  const purchases = await qy(`SELECT s.id, s."referenceNo", COALESCE(su.name,'') AS supplier, s."grandTotal"::float AS total, s."paidAmount"::float AS paid, s.status FROM purchases s LEFT JOIN suppliers su ON su.id=s."supplierId" WHERE s.status<>'returned' AND s."createdAt"::date=$1 ORDER BY s.id`, [d]);
  const sum = (rows: any[], k: string) => rows.reduce((a, r) => a + r[k], 0);
  const total = sum(sales, 'total');
  return {
    date: d, sales, purchases, received, paidOut,
    totals: {
      invoices: sales.length, total, paidOnInvoices: sum(sales, 'paid'), cost, profit: total - cost,
      receivedToday: sum(received, 'amount'), paidOutToday: sum(paidOut, 'amount'), purchasesTotal: sum(purchases, 'total'),
    },
  };
}

/** Sales + purchases per day or per month between two dates (monthly / yearly reports). */
export async function period(from?: string | null, to?: string | null, group?: string | null) {
  if (group !== 'day' && group !== 'month') throw badRequest('group must be day or month');
  const [f, t] = range(from, to);
  const fmt = group === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
  const rows = await qy(`
    WITH s AS (SELECT date_trunc('${group}', "createdAt") p, COUNT(*)::int n, SUM("grandTotal") total, SUM("paidAmount") paid FROM sales WHERE "saleStatus"='completed' AND "createdAt"::date BETWEEN $1 AND $2 GROUP BY 1),
         c AS (SELECT date_trunc('${group}', sa."createdAt") p, SUM(si.qty*pr.cost) cost FROM sale_items si JOIN sales sa ON sa.id=si."saleId" JOIN products pr ON pr.id=si."productId" WHERE sa."saleStatus"='completed' AND sa."createdAt"::date BETWEEN $1 AND $2 GROUP BY 1),
         pu AS (SELECT date_trunc('${group}', "createdAt") p, SUM("grandTotal") total FROM purchases WHERE status<>'returned' AND "createdAt"::date BETWEEN $1 AND $2 GROUP BY 1)
    SELECT to_char(COALESCE(s.p, pu.p), '${fmt}') AS period, COALESCE(s.n,0)::int AS invoices, COALESCE(s.total,0)::float AS sales, COALESCE(s.paid,0)::float AS paid,
           (COALESCE(s.total,0) - COALESCE(s.paid,0))::float AS due, COALESCE(c.cost,0)::float AS cost, (COALESCE(s.total,0) - COALESCE(c.cost,0))::float AS profit, COALESCE(pu.total,0)::float AS purchases
    FROM s FULL JOIN pu ON s.p = pu.p LEFT JOIN c ON c.p = COALESCE(s.p, pu.p) ORDER BY 1`, [f, t]);
  const sum = (k: string) => rows.reduce((a: number, r: any) => a + r[k], 0);
  return { from: f, to: t, rows, totals: { invoices: sum('invoices'), sales: sum('sales'), paid: sum('paid'), due: sum('due'), cost: sum('cost'), profit: sum('profit'), purchases: sum('purchases') } };
}

export async function productsReport(from?: string | null, to?: string | null) {
  const [f, t] = range(from, to);
  const rows = await qy(`
    SELECT p.id, p.code, p.name, COALESCE(u."unitCode",'') AS unit, COALESCE(SUM(si.qty),0)::float AS "qtySold", COALESCE(SUM(si.total),0)::float AS revenue,
           COALESCE(SUM(si.qty*p.cost),0)::float AS cost, (COALESCE(SUM(si.total),0) - COALESCE(SUM(si.qty*p.cost),0))::float AS profit,
           p.qty::float AS stock, p.cost::float AS "unitCost", p.price::float AS "unitPrice"
    FROM products p LEFT JOIN units u ON u.id = p."unitId"
    LEFT JOIN (sale_items si JOIN sales s ON s.id = si."saleId" AND s."saleStatus"='completed' AND s."createdAt"::date BETWEEN $1 AND $2) ON si."productId" = p.id
    GROUP BY p.id, u."unitCode" ORDER BY revenue DESC, p.name`, [f, t]);
  return { from: f, to: t, rows };
}

export async function customersReport(from?: string | null, to?: string | null) {
  const [f, t] = range(from, to);
  const rows = await qy(`
    SELECT c.id, c.name, COALESCE(c."phoneNumber",'') AS phone, COUNT(s.id)::int AS invoices, COALESCE(SUM(s."grandTotal"),0)::float AS billed,
           COALESCE(SUM(s."paidAmount"),0)::float AS paid, (COALESCE(SUM(s."grandTotal"),0) - COALESCE(SUM(s."paidAmount"),0))::float AS due
    FROM customers c LEFT JOIN sales s ON s."customerId" = c.id AND s."saleStatus"='completed' AND s."createdAt"::date BETWEEN $1 AND $2
    GROUP BY c.id ORDER BY billed DESC, c.name`, [f, t]);
  return { from: f, to: t, rows };
}

/** Dashboard numbers for a date range (default: this month). */
export async function dashboard(start?: string | null, end?: string | null) {
  const t0 = today();
  const from = isDate(start) ? start : t0.slice(0, 8) + '01';
  const to = isDate(end) ? end : t0;
  const one = async (sql: string, p: any[] = [from, to]) => (await qy(sql, p))[0];

  const sales = await one(`SELECT COUNT(*)::int AS count, COALESCE(SUM("grandTotal"),0)::float AS total, COALESCE(SUM("paidAmount"),0)::float AS paid FROM sales WHERE "saleStatus"='completed' AND "createdAt"::date BETWEEN $1 AND $2`);
  const purchases = await one(`SELECT COUNT(*)::int AS count, COALESCE(SUM("grandTotal"),0)::float AS total FROM purchases WHERE status <> 'returned' AND "createdAt"::date BETWEEN $1 AND $2`);
  const cost = await one(`SELECT COALESCE(SUM(si.qty * p.cost),0)::float AS cost FROM sale_items si JOIN sales s ON s.id = si."saleId" JOIN products p ON p.id = si."productId" WHERE s."saleStatus"='completed' AND s."createdAt"::date BETWEEN $1 AND $2`);
  const owed = await one(`SELECT COALESCE(SUM("grandTotal" - "paidAmount"),0)::float AS due, COUNT(*)::int AS count FROM purchases WHERE "paymentStatus" <> 'paid' AND status <> 'returned'`, []);
  const receivable = await one(`SELECT COALESCE(SUM("grandTotal" - "paidAmount"),0)::float AS due, COUNT(*)::int AS count FROM sales WHERE "paymentStatus" <> 'paid' AND "saleStatus" NOT IN ('draft','returned')`, []);

  const lowStock = await qy(`SELECT id, name, code, "alertQuantity", qty::float AS qty FROM products WHERE "alertQuantity" IS NOT NULL AND "isActive" = true AND qty <= "alertQuantity" ORDER BY qty ASC LIMIT 10`);
  const topProducts = await qy(`
    SELECT p.name, SUM(si.qty)::float AS qty, SUM(si.total)::float AS amount
    FROM sale_items si JOIN products p ON p.id = si."productId" JOIN sales s ON s.id = si."saleId"
    WHERE s."saleStatus"='completed' AND s."createdAt"::date BETWEEN $1 AND $2 GROUP BY p.name ORDER BY qty DESC LIMIT 5`, [from, to]);
  const monthly = await qy(`
    SELECT to_char(m, 'YYYY-MM') AS month,
      COALESCE((SELECT SUM("grandTotal") FROM sales WHERE "saleStatus"='completed' AND date_trunc('month',"createdAt")=m),0)::float AS sales,
      COALESCE((SELECT SUM("grandTotal") FROM purchases WHERE status <> 'returned' AND date_trunc('month',"createdAt")=m),0)::float AS purchases
    FROM generate_series(date_trunc('month', localtimestamp) - interval '11 months', date_trunc('month', localtimestamp), interval '1 month') AS m ORDER BY m`);
  const recentSales = await qy(`
    SELECT s.id, s."referenceNo", s."grandTotal"::float AS "grandTotal", s."paymentStatus", s."saleStatus", s."createdAt", c.name AS customer
    FROM sales s LEFT JOIN customers c ON c.id = s."customerId" ORDER BY s.id DESC LIMIT 5`);

  return {
    range: { from, to }, sales, purchases,
    profit: Math.round((sales.total - cost.cost) * 100) / 100,
    due: Math.round(receivable.due * 100) / 100, dueCount: receivable.count,
    purchaseDue: Math.round(owed.due * 100) / 100, purchaseDueCount: owed.count,
    lowStock, topProducts, monthly, recentSales,
  };
}
