import { handler } from '@/server/http';
import { cancelPurchase } from '@/server/purchases';

export const dynamic = 'force-dynamic';

/** POST /api/purchases/:id/return { note? } — the whole document is returned / cancelled (stock moves back) */
export const POST = handler({ perm: 'purchases' }, async (c) => cancelPurchase(c.id(), (await c.body()).note));
