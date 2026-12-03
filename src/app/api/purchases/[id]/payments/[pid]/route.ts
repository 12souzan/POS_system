import { handler } from '@/server/http';
import { purchasePayment } from '@/server/purchases';

export const dynamic = 'force-dynamic';

/** PATCH | DELETE /api/purchases/:id/payments/:pid */
export const PATCH = handler({ perm: 'purchases' }, async (c) => purchasePayment.update(c.id(), c.id('pid'), await c.body()));
export const DELETE = handler({ perm: 'purchases' }, (c) => purchasePayment.remove(c.id(), c.id('pid')));
