import { BadRequestException, Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PermModule } from '../common/decorators';

const isDate = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

@Injectable()
export class ReportsService {
  constructor(@InjectDataSource() private ds: DataSource) {}
  private q = (sql: string, p: any[] = []) => this.ds.query(sql, p);
  private range(from?: string, to?: string): [string, string] {
    const today = new Date().toLocaleDateString('en-CA');
    const f = isDate(from) ? from! : today.slice(0, 8) + '01', t = isDate(to) ? to! : today;
    return [f, t];
  }

  /** Everything that happened on one day: invoices, money received by method, purchases. */
  async daily(date?: string) {
    const d = isDate(date) ? date! : new Date().toLocaleDateString('en-CA');
    const sales = await this.q(`
      SELECT s.id, s."referenceNo", s."createdAt", COALESCE(c.name,'') AS customer, s."grandTotal"::float AS total, s."paidAmount"::float AS paid, s."paymentStatus"
      FROM sales s LEFT JOIN customers c ON c.id = s."customerId" WHERE s."saleStatus"='completed' AND s."createdAt"::date = $1 ORDER BY s.id`, [d]);
    const cost = (await this.q(`SELECT COALESCE(SUM(si.qty*p.cost),0)::float AS cost FROM sale_items si JOIN sales s ON s.id=si."saleId" JOIN products p ON p.id=si."productId" WHERE s."saleStatus"='completed' AND s."createdAt"::date=$1`, [d]))[0].cost;
    const received = await this.q(`SELECT method, SUM(amount)::float AS amount FROM payments WHERE "saleId" IS NOT NULL AND "createdAt"::date=$1 GROUP BY method ORDER BY method`, [d]);
    const paidOut = await this.q(`SELECT method, SUM(amount)::float AS amount FROM payments WHERE "purchaseId" IS NOT NULL AND "createdAt"::date=$1 GROUP BY method ORDER BY method`, [d]);
    const purchases = await this.q(`SELECT s.id, s."referenceNo", COALESCE(su.name,'') AS supplier, s."grandTotal"::float AS total, s."paidAmount"::float AS paid, s.status FROM purchases s LEFT JOIN suppliers su ON su.id=s."supplierId" WHERE s.status<>'returned' AND s."createdAt"::date=$1 ORDER BY s.id`, [d]);
    const total = sales.reduce((a: number, s: any) => a + s.total, 0);
    return {
      date: d, sales, purchases, received, paidOut,
      totals: { invoices: sales.length, total, paidOnInvoices: sales.reduce((a: number, s: any) => a + s.paid, 0), cost, profit: total - cost,
        receivedToday: received.reduce((a: number, r: any) => a + r.amount, 0), paidOutToday: paidOut.reduce((a: number, r: any) => a + r.amount, 0),
        purchasesTotal: purchases.reduce((a: number, p: any) => a + p.total, 0) },
    };
  }

  /** Sales + purchases per day or per month between two dates (monthly / yearly reports). */
  async period(from?: string, to?: string, group?: string) {
    if (group !== 'day' && group !== 'month') throw new BadRequestException('group must be day or month');
    const [f, t] = this.range(from, to);
    const fmt = group === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
    const rows = await this.q(`
      WITH s AS (SELECT date_trunc('${group}', "createdAt") p, COUNT(*)::int n, SUM("grandTotal") total, SUM("paidAmount") paid FROM sales WHERE "saleStatus"='completed' AND "createdAt"::date BETWEEN $1 AND $2 GROUP BY 1),
           c AS (SELECT date_trunc('${group}', sa."createdAt") p, SUM(si.qty*pr.cost) cost FROM sale_items si JOIN sales sa ON sa.id=si."saleId" JOIN products pr ON pr.id=si."productId" WHERE sa."saleStatus"='completed' AND sa."createdAt"::date BETWEEN $1 AND $2 GROUP BY 1),
           pu AS (SELECT date_trunc('${group}', "createdAt") p, SUM("grandTotal") total FROM purchases WHERE status<>'returned' AND "createdAt"::date BETWEEN $1 AND $2 GROUP BY 1)
      SELECT to_char(COALESCE(s.p, pu.p), '${fmt}') AS period, COALESCE(s.n,0)::int AS invoices, COALESCE(s.total,0)::float AS sales, COALESCE(s.paid,0)::float AS paid,
             (COALESCE(s.total,0) - COALESCE(s.paid,0))::float AS due, COALESCE(c.cost,0)::float AS cost, (COALESCE(s.total,0) - COALESCE(c.cost,0))::float AS profit, COALESCE(pu.total,0)::float AS purchases
      FROM s FULL JOIN pu ON s.p = pu.p LEFT JOIN c ON c.p = COALESCE(s.p, pu.p) ORDER BY 1`, [f, t]);
    const sum = (k: string) => rows.reduce((a: number, r: any) => a + r[k], 0);
    return { from: f, to: t, rows, totals: { invoices: sum('invoices'), sales: sum('sales'), paid: sum('paid'), due: sum('due'), cost: sum('cost'), profit: sum('profit'), purchases: sum('purchases') } };
  }

  async products(from?: string, to?: string) {
    const [f, t] = this.range(from, to);
    const rows = await this.q(`
      SELECT p.id, p.code, p.name, COALESCE(u."unitCode",'') AS unit, COALESCE(SUM(si.qty),0)::float AS "qtySold", COALESCE(SUM(si.total),0)::float AS revenue,
             COALESCE(SUM(si.qty*p.cost),0)::float AS cost, (COALESCE(SUM(si.total),0) - COALESCE(SUM(si.qty*p.cost),0))::float AS profit,
             p.qty::float AS stock, p.cost::float AS "unitCost", p.price::float AS "unitPrice"
      FROM products p LEFT JOIN units u ON u.id = p."unitId"
      LEFT JOIN (sale_items si JOIN sales s ON s.id = si."saleId" AND s."saleStatus"='completed' AND s."createdAt"::date BETWEEN $1 AND $2) ON si."productId" = p.id
      GROUP BY p.id, u."unitCode" ORDER BY revenue DESC, p.name`, [f, t]);
    return { from: f, to: t, rows };
  }

  async customers(from?: string, to?: string) {
    const [f, t] = this.range(from, to);
    const rows = await this.q(`
      SELECT c.id, c.name, COALESCE(c."phoneNumber",'') AS phone, COUNT(s.id)::int AS invoices, COALESCE(SUM(s."grandTotal"),0)::float AS billed,
             COALESCE(SUM(s."paidAmount"),0)::float AS paid, (COALESCE(SUM(s."grandTotal"),0) - COALESCE(SUM(s."paidAmount"),0))::float AS due
      FROM customers c LEFT JOIN sales s ON s."customerId" = c.id AND s."saleStatus"='completed' AND s."createdAt"::date BETWEEN $1 AND $2
      GROUP BY c.id ORDER BY billed DESC, c.name`, [f, t]);
    return { from: f, to: t, rows };
  }
}

@Controller('reports') @PermModule('reports')
export class ReportsController {
  constructor(private r: ReportsService) {}
  @Get('daily') daily(@Query('date') date?: string) { return this.r.daily(date); }
  @Get('period') period(@Query('from') from?: string, @Query('to') to?: string, @Query('group') group = 'day') { return this.r.period(from, to, group); }
  @Get('products') products(@Query('from') from?: string, @Query('to') to?: string) { return this.r.products(from, to); }
  @Get('customers') customers(@Query('from') from?: string, @Query('to') to?: string) { return this.r.customers(from, to); }
}

@Module({ controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
