import { handler } from '@/server/http';
import { deletePurchase, getPurchase, updatePurchase } from '@/server/purchases';

export const dynamic = 'force-dynamic';

/** GET /api/purchases/:id   PATCH (supplier / note)   DELETE (stock is removed) */
export const GET = handler({ perm: 'purchases' }, (c) => getPurchase(c.id()));
export const PATCH = handler({ perm: 'purchases' }, async (c) => updatePurchase(c.id(), await c.body()));
export const DELETE = handler({ perm: 'purchases' }, (c) => deletePurchase(c.id()));
