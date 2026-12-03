import { handler } from '@/server/http';
import { refundSale } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** POST /api/sales/:id/refunds { amount, method, note } — money given back (negative payment) */
export const POST = handler({ perm: 'sales' }, async (c) => refundSale(c.id(), await c.body(), c.user!.id));
