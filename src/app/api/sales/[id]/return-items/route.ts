import { handler } from '@/server/http';
import { returnSaleItems } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** POST /api/sales/:id/return-items { items: [{ itemId, qty }], note?, refund?: { amount, method } } — see docs/item-returns.md */
export const POST = handler({ perm: 'sales' }, async (c) => returnSaleItems(c.id(), await c.body(), c.user!.id));
