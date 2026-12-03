import { collection, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET /api/brands?page=&limit=&search=&all=1   POST /api/brands */
const r = collection(RES.brands);
export const GET = r.GET;
export const POST = r.POST;
