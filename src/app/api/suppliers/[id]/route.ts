import { item, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET | PATCH | DELETE /api/suppliers/:id */
const r = item(RES.suppliers);
export const GET = r.GET;
export const PATCH = r.PATCH;
export const DELETE = r.DELETE;
