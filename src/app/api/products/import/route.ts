import { handler } from '@/server/http';
import { importProducts } from '@/server/products';

export const dynamic = 'force-dynamic';

/** POST /api/products/import { rows: [{ code, name, category, brand, unit, cost, price, qty, alert_quantity }] } */
export const POST = handler({ perm: 'products' }, async (c) => importProducts((await c.body()).rows ?? []));
