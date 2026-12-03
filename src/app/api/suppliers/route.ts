import { collection, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET /api/suppliers?page=&limit=&search=&all=1   POST /api/suppliers */
const r = collection(RES.suppliers);
export const GET = r.GET;
export const POST = r.POST;
