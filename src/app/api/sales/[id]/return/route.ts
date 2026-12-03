import { handler } from '@/server/http';
import { cancelSale } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** POST /api/sales/:id/return { note? } — the whole document is returned / cancelled (stock moves back) */
export const POST = handler({ perm: 'sales' }, async (c) => cancelSale(c.id(), (await c.body()).note));
