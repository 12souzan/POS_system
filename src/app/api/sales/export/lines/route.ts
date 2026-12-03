import { handler } from '@/server/http';
import { exportLines } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** GET /api/sales/export/lines -> one row per invoice line (CSV export) */
export const GET = handler({ perm: 'sales' }, () => exportLines());
