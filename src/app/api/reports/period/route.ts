import { handler } from '@/server/http';
import { period } from '@/server/reports';

export const dynamic = 'force-dynamic';

/** GET /api/reports/period?group=day|month&from=&to= */
export const GET = handler({ perm: 'reports' }, (c) => period(c.query.get('from'), c.query.get('to'), c.query.get('group') ?? 'day'));
