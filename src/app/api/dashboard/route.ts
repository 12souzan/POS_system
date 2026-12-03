import { handler } from '@/server/http';
import { dashboard } from '@/server/reports';

export const dynamic = 'force-dynamic';

/** GET /api/dashboard?start=YYYY-MM-DD&end=YYYY-MM-DD (any logged-in user) */
export const GET = handler({}, (c) => dashboard(c.query.get('start'), c.query.get('end')));
