import { handler } from '@/server/http';
import { refundPurchase } from '@/server/purchases';

export const dynamic = 'force-dynamic';

/** POST /api/purchases/:id/refunds { amount, method, note } — money given back (negative payment) */
export const POST = handler({ perm: 'purchases' }, async (c) => refundPurchase(c.id(), await c.body(), c.user!.id));
