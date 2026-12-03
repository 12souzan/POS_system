import { item, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET | PATCH | DELETE /api/categories/:id */
const r = item(RES.categories);
export const GET = r.GET;
export const PATCH = r.PATCH;
export const DELETE = r.DELETE;
