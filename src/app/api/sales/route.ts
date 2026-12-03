import { handler } from '@/server/http';
import { createSale, listSales } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** GET /api/sales?search=&customerId=&status=unpaid&page=&limit=&all=1   POST /api/sales (POS) */
export const GET = handler({ perm: 'sales' }, (c) => listSales(c.query));
export const POST = handler({ perm: 'sales' }, async (c) => createSale(await c.body(), c.user!.id));
