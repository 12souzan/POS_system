import { handler } from '@/server/http';
import { salePayment } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** POST /api/sales/:id/payments { amount, method, note, date } */
export const POST = handler({ perm: 'sales' }, async (c) => salePayment.add(c.id(), await c.body(), c.user!.id));
