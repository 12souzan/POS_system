import { handler } from '@/server/http';
import { returnPurchaseItems } from '@/server/purchases';

export const dynamic = 'force-dynamic';

/** POST /api/purchases/:id/return-items { items: [{ itemId, qty }], note?, refund?: { amount, method } } — see docs/item-returns.md */
export const POST = handler({ perm: 'purchases' }, async (c) => returnPurchaseItems(c.id(), await c.body(), c.user!.id));
