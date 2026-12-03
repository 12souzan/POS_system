import { handler } from '@/server/http';
import { createPurchase, listPurchases } from '@/server/purchases';

export const dynamic = 'force-dynamic';

/** GET /api/purchases?search=&status=unpaid&page=&limit=&all=1   POST /api/purchases */
export const GET = handler({ perm: 'purchases' }, (c) => listPurchases(c.query));
export const POST = handler({ perm: 'purchases' }, async (c) => createPurchase(await c.body(), c.user!.id));
