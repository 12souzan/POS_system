/**
 * One-time import of the OLD Laravel (MySQL/MariaDB) data into the new PostgreSQL schema.
 *   1) docker compose --profile import up -d mysql-legacy      (loads legacy/legacy.sql)
 *   2) cd api && npm install && npm run import:legacy
 * WARNING: empties the new tables first (that is why --yes is required).
 * Original ids are kept, so every relation stays intact. Laravel password hashes keep working.
 * Product photos: copy the old folder  system/public/images/product  into  pos-system/uploads/product
 */
import 'reflect-metadata';
import * as mysql from 'mysql2/promise';
import { DataSource, EntityTarget } from 'typeorm';
import { entities } from '../database/entities';
import { Brand, Category, Unit } from '../catalog/catalog.entities';
import { ensureUnits } from '../database/defaults';
import { Payment } from '../database/payment.entity';
import { Customer, Supplier } from '../partners/partners.entities';
import { Product } from '../products/product.entities';
import { Purchase, PurchaseItem } from '../purchases/purchases.entities';
import { Sale, SaleItem } from '../sales/sales.entities';
import { DEFAULT_SETTINGS, Setting } from '../settings/settings.module';
import { Role } from '../users/role.entity';
import { User } from '../users/user.entity';

const env = process.env;
const num = (v: any, d = 0) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v));
// Dates stay as plain local-time strings ("2026-11-29 21:19:00") so no time-zone shifting happens.
const ts = (v: any) => (v && !String(v).startsWith('0000') ? String(v) : undefined);
const dateOnly = (v: any) => (v && !String(v).startsWith('0000') ? String(v).slice(0, 10) : null);
const bool = (v: any) => v === 1 || v === true || v === '1';
const stamps = (r: any) => ({ createdAt: ts(r.created_at), updatedAt: ts(r.updated_at) });
const payStatus = (paid: number, grand: number) => (paid <= 0 ? 'pending' : paid + 0.0001 >= grand ? 'paid' : 'partial');
const SALE_STATUS: any = { 1: 'completed', 2: 'completed', 3: 'draft' };
const PURCHASE_STATUS: any = { 1: 'received', 2: 'received', 3: 'pending', 4: 'ordered' };
const NO_PHOTO = 'zummXD2dvAtI.png'; // the old system's placeholder image

type Col = { prop: string; db: string; json: boolean };
/** Multi-row INSERT that includes the id; missing values use the column DEFAULT (e.g. now()). */
function buildInsert(table: string, columns: Col[], rows: any[]) {
  const params: any[] = [];
  const tuples = rows.map((r) => '(' + columns.map((c) => {
    const v = r[c.prop];
    if (v === undefined) return 'DEFAULT';
    params.push(c.json && v !== null ? JSON.stringify(v) : v);
    return `$${params.length}`;
  }).join(', ') + ')');
  return { sql: `INSERT INTO "${table}" (${columns.map((c) => `"${c.db}"`).join(', ')}) VALUES ${tuples.join(', ')}`, params };
}

async function main() {
  if (!process.argv.includes('--yes')) throw new Error('Refusing to run without --yes (this empties the new database).');

  const my = await mysql.createConnection({
    host: env.LEGACY_DB_HOST ?? 'localhost', port: +(env.LEGACY_DB_PORT ?? 3307),
    user: env.LEGACY_DB_USER ?? 'root', password: env.LEGACY_DB_PASSWORD ?? 'legacy',
    database: env.LEGACY_DB_NAME ?? 'legacy', dateStrings: true,
  });
  const q = async (sql: string) => (await my.query(sql))[0] as any[];

  const ds = new DataSource({
    type: 'postgres', host: env.DB_HOST ?? 'localhost', port: +(env.DB_PORT ?? 5432),
    username: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME, entities, synchronize: true,
  });
  await ds.initialize();
  // drop tables of removed features if an older version left them behind
  await ds.query('DROP TABLE IF EXISTS "product_stock", "warehouses", "billers", "taxes", "customer_groups" CASCADE');
  await ds.synchronize();

  const tables = ds.entityMetadatas.map((m) => `"${m.tableName}"`).join(', ');
  await ds.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);

  // NOTE: TypeORM's insert() drops the "id" of auto-increment columns, which would renumber everything. Plain SQL keeps old ids.
  const insert = async (target: EntityTarget<any>, rows: any[]) => {
    const meta = ds.getMetadata(target);
    if (rows.length) {
      const columns = meta.columns.filter((c) => rows.some((r) => r[c.propertyName] !== undefined))
        .map((c) => ({ prop: c.propertyName, db: c.databaseName, json: c.type === 'jsonb' }));
      for (let i = 0; i < rows.length; i += 500) {
        const { sql, params } = buildInsert(meta.tableName, columns, rows.slice(i, i + 500));
        await ds.query(sql, params);
      }
    }
    await ds.query(`SELECT setval(pg_get_serial_sequence('"${meta.tableName}"','id'), COALESCE((SELECT MAX(id) FROM "${meta.tableName}"),0)+1, false)`);
    console.log(`  ${meta.tableName}: ${rows.length}`);
  };
  const ids = (rows: any[]) => new Set(rows.map((r) => r.id));
  const ref = (set: Set<number>, v: any) => (v && set.has(Number(v)) ? Number(v) : null);

  console.log('Importing...');

  // --- roles & permissions ---
  const perms = await q('SELECT id, name FROM permissions');
  const rhp = await q('SELECT role_id, permission_id FROM role_has_permissions');
  const permName = new Map(perms.map((p) => [p.id, p.name]));
  const oldRoles = await q('SELECT * FROM roles');
  await insert(Role, oldRoles.map((r) => ({
    id: r.id, name: r.name, description: r.description, isActive: bool(r.is_active), ...stamps(r),
    // The old "Admin" role (id 1) gets full access; others keep their exact permission list.
    permissions: r.id === 1 ? ['*'] : rhp.filter((x) => x.role_id === r.id).map((x) => permName.get(x.permission_id)).filter(Boolean),
  })));
  const roleIds = ids(oldRoles);

  // --- catalog ---
  const units = await q('SELECT * FROM units');
  await insert(Unit, units.map((r) => ({ id: r.id, unitCode: r.unit_code, unitName: r.unit_name, isActive: bool(r.is_active), ...stamps(r) })));
  const cats = await q('SELECT * FROM categories');
  await insert(Category, cats.map((r) => ({ id: r.id, name: r.name, parentId: null, isActive: bool(r.is_active), ...stamps(r) })));
  const catIds = ids(cats);
  for (const c of cats.filter((c) => c.parent_id && catIds.has(c.parent_id))) await ds.getRepository(Category).update(c.id, { parentId: c.parent_id });
  const brands = await q('SELECT * FROM brands');
  await insert(Brand, brands.map((r) => ({ id: r.id, title: r.title, isActive: bool(r.is_active), ...stamps(r) })));

  // --- customers & suppliers (taxes, customer groups, warehouses and billers are NOT imported) ---
  const contact = (r: any) => ({ id: r.id, name: r.name, email: r.email, phoneNumber: r.phone_number, address: r.address, city: r.city, isActive: bool(r.is_active), ...stamps(r) });
  const customers = await q('SELECT * FROM customers');
  await insert(Customer, customers.map(contact));
  const suppliers = await q('SELECT * FROM suppliers');
  await insert(Supplier, suppliers.map(contact));

  // --- users (Laravel $2y$ bcrypt hashes work once rewritten to $2b$) ---
  const users = (await q('SELECT * FROM users')).filter((u) => !bool(u.is_deleted));
  await insert(User, users.map((r) => ({ id: r.id, name: r.name, email: r.email, password: String(r.password).replace(/^\$2y\$/, '$2b$'),
    phone: r.phone, roleId: ref(roleIds, r.role_id), isActive: bool(r.is_active), ...stamps(r) })));
  const userIds = ids(users);

  // --- products: the old system keeps the TOTAL stock in products.qty (product_warehouse is only a partial breakdown) ---
  const products = await q('SELECT * FROM products');
  const seenCodes = new Set<string>();
  await insert(Product, products.map((r) => {
    let code = String(r.code ?? r.id); if (seenCodes.has(code)) code = `${code}-${r.id}`; seenCodes.add(code);
    const photo = String(r.image ?? '').split(',')[0].trim();
    return {
      id: r.id, name: r.name, code, categoryId: ref(catIds, r.category_id), brandId: ref(ids(brands), r.brand_id), unitId: ref(ids(units), r.unit_id),
      cost: num(r.cost), price: num(r.price), qty: Math.round(num(r.qty) * 1000) / 1000, alertQuantity: r.alert_quantity,
      image: photo && photo !== NO_PHOTO ? `/uploads/product/${photo}` : null, details: r.product_details || null,
      isActive: bool(r.is_active), ...stamps(r),
    };
  }));
  const productIds = ids(products);

  // --- sales ---
  const sales = await q('SELECT * FROM sales');
  const refNos = new Set<string>();
  await insert(Sale, sales.map((r) => {
    let referenceNo = String(r.reference_no); if (refNos.has(referenceNo)) referenceNo = `${referenceNo}-${r.id}`; refNos.add(referenceNo);
    return {
      id: r.id, referenceNo, userId: ref(userIds, r.user_id), customerId: ref(ids(customers), r.customer_id),
      totalPrice: num(r.total_price), orderDiscount: num(r.order_discount), shippingCost: num(r.shipping_cost), grandTotal: num(r.grand_total),
      paidAmount: num(r.paid_amount), saleStatus: SALE_STATUS[r.sale_status] ?? 'completed', paymentStatus: payStatus(num(r.paid_amount), num(r.grand_total)),
      note: r.sale_note, ...stamps(r),
    };
  }));
  const saleIds = ids(sales);
  const productSales = (await q('SELECT * FROM product_sales')).filter((r) => saleIds.has(r.sale_id) && productIds.has(r.product_id));
  await insert(SaleItem, productSales.map((r) => ({ id: r.id, saleId: r.sale_id, productId: r.product_id, qty: num(r.qty), unitPrice: num(r.net_unit_price),
    discount: num(r.discount), total: num(r.total), ...stamps(r) })));

  // --- purchases ---
  const purchases = await q('SELECT * FROM purchases');
  const prRefs = new Set<string>();
  await insert(Purchase, purchases.map((r) => {
    let referenceNo = String(r.reference_no); if (prRefs.has(referenceNo)) referenceNo = `${referenceNo}-${r.id}`; prRefs.add(referenceNo);
    return {
      id: r.id, referenceNo, userId: ref(userIds, r.user_id), supplierId: ref(ids(suppliers), r.supplier_id),
      totalCost: num(r.total_cost), orderDiscount: num(r.order_discount), shippingCost: num(r.shipping_cost), grandTotal: num(r.grand_total),
      paidAmount: num(r.paid_amount), status: PURCHASE_STATUS[r.status] ?? 'received', paymentStatus: payStatus(num(r.paid_amount), num(r.grand_total)),
      note: r.note, ...stamps(r),
    };
  }));
  const purchaseIds = ids(purchases);
  const productPurchases = (await q('SELECT * FROM product_purchases')).filter((r) => purchaseIds.has(r.purchase_id) && productIds.has(r.product_id));
  await insert(PurchaseItem, productPurchases.map((r) => ({ id: r.id, purchaseId: r.purchase_id, productId: r.product_id, qty: num(r.qty),
    unitCost: num(r.net_unit_cost), discount: num(r.discount), total: num(r.total), ...stamps(r) })));

  // --- payments ---
  const payments = (await q('SELECT * FROM payments')).filter((r) => (r.sale_id ? saleIds.has(r.sale_id) : purchaseIds.has(r.purchase_id)));
  await insert(Payment, payments.map((r) => ({ id: r.id, referenceNo: r.payment_reference, saleId: r.sale_id || null, purchaseId: r.purchase_id || null,
    userId: ref(userIds, r.user_id), amount: num(r.amount), change: num(r.change), method: String(r.paying_method ?? 'cash').toLowerCase(), note: r.payment_note, ...stamps(r) })));

  // --- shop settings + make sure Piece / Metre exist ---
  await insert(Setting, [{ id: 1, ...DEFAULT_SETTINGS }]);
  await ensureUnits(ds);

  console.log('\nDone. Not imported (not in the new app): taxes, customer groups, warehouses, billers, payroll, attendance, quotations, returns, gift cards, coupons, expenses, deliveries, transfers, adjustments, product variants.');
  await my.end();
  await ds.destroy();
}

main().catch((e) => { console.error(e); process.exit(1); });
