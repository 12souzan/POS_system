import { handler } from '@/server/http';
import { productsReport } from '@/server/reports';

export const dynamic = 'force-dynamic';

/** GET /api/reports/products?from=&to= */
export const GET = handler({ perm: 'reports' }, (c) => productsReport(c.query.get('from'), c.query.get('to')));
