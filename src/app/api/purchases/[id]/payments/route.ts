import { handler } from '@/server/http';
import { purchasePayment } from '@/server/purchases';

export const dynamic = 'force-dynamic';

/** POST /api/purchases/:id/payments { amount, method, note, date } */
export const POST = handler({ perm: 'purchases' }, async (c) => purchasePayment.add(c.id(), await c.body(), c.user!.id));
