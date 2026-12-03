import { db } from '@/server/db';
import { handler } from '@/server/http';
import { customerPriceLog } from '@/server/pricing';

export const dynamic = 'force-dynamic';

/** GET /api/customers/:id/price-log -> every product line sold to this customer */
export const GET = handler({ perm: 'customers' }, (c) => customerPriceLog(db, c.id()));
