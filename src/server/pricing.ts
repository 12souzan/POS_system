import { Db } from './db';

/**
 * The price a customer paid LAST TIME for each product (from his completed invoices).
 * No extra table: every invoice line already stores its unit price.
 */
export function lastPrices(c: Db, customerId: number, productIds?: number[]) {
  const params: any[] = [customerId];
  let filter = '';
  if (productIds?.length) { params.push(productIds); filter = 'AND si."productId" = ANY($2::int[])'; }
  return c.query<{ productId: number; price: number; date: string; invoice: string }>(
    `SELECT DISTINCT ON (si."productId") si."productId" AS "productId", si."unitPrice"::float AS price, s."createdAt" AS date, s."referenceNo" AS invoice
     FROM sale_items si JOIN sales s ON s.id = si."saleId"
     WHERE s."customerId" = $1 AND s."saleStatus" = 'completed' AND si.qty > 0 ${filter}
     ORDER BY si."productId", s."createdAt" DESC, s.id DESC`, params);
}

/** Every line ever sold to this customer, newest first (the "price log"). */
export function customerPriceLog(c: Db, customerId: number) {
  return c.query(
    `SELECT si.id, s.id AS "saleId", s."referenceNo" AS invoice, s."createdAt" AS date, p.id AS "productId", p.name, p.code,
            COALESCE(u."unitCode",'') AS unit, si.qty::float AS qty, si."unitPrice"::float AS price, p.price::float AS "mainPrice"
     FROM sale_items si JOIN sales s ON s.id = si."saleId" JOIN products p ON p.id = si."productId" LEFT JOIN units u ON u.id = p."unitId"
     WHERE s."customerId" = $1 AND s."saleStatus" = 'completed' AND si.qty > 0
     ORDER BY s."createdAt" DESC, si.id DESC`, [customerId]);
}

/** Every line ever sold of this product, with the customer (price log by product). */
export function productPriceLog(c: Db, productId: number) {
  return c.query(
    `SELECT si.id, s.id AS "saleId", s."referenceNo" AS invoice, s."createdAt" AS date, c.id AS "customerId", COALESCE(c.name,'Walk-in') AS customer,
            si.qty::float AS qty, si."unitPrice"::float AS price
     FROM sale_items si JOIN sales s ON s.id = si."saleId" LEFT JOIN customers c ON c.id = s."customerId"
     WHERE si."productId" = $1 AND s."saleStatus" = 'completed' AND si.qty > 0
     ORDER BY s."createdAt" DESC, si.id DESC`, [productId]);
}
