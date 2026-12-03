import { collection, RES } from '@/server/crud';

export const dynamic = 'force-dynamic';

/** GET /api/proposals?page=&limit=&search=&all=1   POST /api/proposals */
const r = collection(RES.proposals);
export const GET = r.GET;
export const POST = r.POST;
