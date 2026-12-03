import { collection, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET /api/categories?page=&limit=&search=&all=1   POST /api/categories */
const r = collection(RES.categories);
export const GET = r.GET;
export const POST = r.POST;
