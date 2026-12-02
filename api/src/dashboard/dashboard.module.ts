import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Injectable()
export class DashboardService {
  constructor(@InjectDataSource() private ds: DataSource) {}

  async stats(start?: string, end?: string) {
    const now = new Date();
    const from = start || new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA');
    const to = end || now.toLocaleDateString('en-CA');
    const one = async (sql: string) => (await this.ds.query(sql, [from, to]))[0];

    const sales = await one(`SELECT COUNT(*)::int AS count, COALESCE(SUM("grandTotal"),0)::float AS total, COALESCE(SUM("paidAmount"),0)::float AS paid FROM sales WHERE "saleStatus"='completed' AND "createdAt"::date BETWEEN $1 AND $2`);
    const purchases = await one(`SELECT COUNT(*)::int AS count, COALESCE(SUM("grandTotal"),0)::float AS total FROM purchases WHERE status <> 'returned' AND "createdAt"::date BETWEEN $1 AND $2`);
    const cost = await one(`SELECT COALESCE(SUM(si.qty * p.cost),0)::float AS cost FROM sale_items si JOIN sales s ON s.id = si."saleId" JOIN products p ON p.id = si."productId" WHERE s."saleStatus"='completed' AND s."createdAt"::date BETWEEN $1 AND $2`);
    const owed = (await this.ds.query(`SELECT COALESCE(SUM("grandTotal" - "paidAmount"),0)::float AS due, COUNT(*)::int AS count FROM purchases WHERE "paymentStatus" <> 'paid' AND status <> 'returned'`))[0];
    const receivable = (await this.ds.query(`SELECT COALESCE(SUM("grandTotal" - "paidAmount"),0)::float AS due, COUNT(*)::int AS count FROM sales WHERE "paymentStatus" <> 'paid' AND "saleStatus" NOT IN ('draft','returned')`))[0];

    const lowStock = await this.ds.query(`SELECT id, name, code, "alertQuantity", qty::float AS qty FROM products WHERE "alertQuantity" IS NOT NULL AND "isActive" = true AND qty <= "alertQuantity" ORDER BY qty ASC LIMIT 10`);
    const topProducts = await this.ds.query(`
      SELECT p.name, SUM(si.qty)::float AS qty, SUM(si.total)::float AS amount
      FROM sale_items si JOIN products p ON p.id = si."productId" JOIN sales s ON s.id = si."saleId"
      WHERE s."saleStatus"='completed' AND s."createdAt"::date BETWEEN $1 AND $2 GROUP BY p.name ORDER BY qty DESC LIMIT 5`, [from, to]);
    const monthly = await this.ds.query(`
      SELECT to_char(m, 'YYYY-MM') AS month,
        COALESCE((SELECT SUM("grandTotal") FROM sales WHERE "saleStatus"='completed' AND date_trunc('month',"createdAt")=m),0)::float AS sales,
        COALESCE((SELECT SUM("grandTotal") FROM purchases WHERE status <> 'returned' AND date_trunc('month',"createdAt")=m),0)::float AS purchases
      FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') AS m ORDER BY m`);
    const recentSales = await this.ds.query(`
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
}

@Controller('dashboard')
export class DashboardController {
  constructor(private s: DashboardService) {}
  @Get() get(@Query('start') start?: string, @Query('end') end?: string) { return this.s.stats(start, end); }
}

@Module({ controllers: [DashboardController], providers: [DashboardService] })
export class DashboardModule {}
