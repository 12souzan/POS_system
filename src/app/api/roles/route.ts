import { collection, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET /api/roles?page=&limit=&search=&all=1   POST /api/roles */
const r = collection(RES.roles);
export const GET = r.GET;
export const POST = r.POST;
