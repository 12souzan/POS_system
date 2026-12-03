import { handler } from '@/server/http';
import { deleteSale, getSale, updateNote } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** GET /api/sales/:id   PATCH (note)   DELETE (stock goes back) */
export const GET = handler({ perm: 'sales' }, (c) => getSale(c.id()));
export const PATCH = handler({ perm: 'sales' }, async (c) => updateNote(c.id(), await c.body()));
export const DELETE = handler({ perm: 'sales' }, (c) => deleteSale(c.id()));
