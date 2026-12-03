import { handler } from '@/server/http';
import { daily } from '@/server/reports';

export const dynamic = 'force-dynamic';

/** GET /api/reports/daily?date=YYYY-MM-DD */
export const GET = handler({ perm: 'reports' }, (c) => daily(c.query.get('date')));
