import { handler } from '@/server/http';
import { customersReport } from '@/server/reports';

export const dynamic = 'force-dynamic';

/** GET /api/reports/customers?from=&to= */
export const GET = handler({ perm: 'reports' }, (c) => customersReport(c.query.get('from'), c.query.get('to')));
