import { handler } from '@/server/http';
import { salePayment } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** PATCH | DELETE /api/sales/:id/payments/:pid */
export const PATCH = handler({ perm: 'sales' }, async (c) => salePayment.update(c.id(), c.id('pid'), await c.body()));
export const DELETE = handler({ perm: 'sales' }, (c) => salePayment.remove(c.id(), c.id('pid')));
