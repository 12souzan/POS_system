import { item, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET | PATCH | DELETE /api/users/:id */
const r = item(RES.users);
export const GET = r.GET;
export const PATCH = r.PATCH;
export const DELETE = r.DELETE;
