import { collection, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET /api/users?page=&limit=&search=&all=1   POST /api/users */
const r = collection(RES.users);
export const GET = r.GET;
export const POST = r.POST;
