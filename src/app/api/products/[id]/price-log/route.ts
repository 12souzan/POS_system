import { db } from '@/server/db';
import { handler } from '@/server/http';
import { productPriceLog } from '@/server/pricing';

export const dynamic = 'force-dynamic';

/** GET /api/products/:id/price-log -> who bought this product and at which price (newest first) */
export const GET = handler({ perm: 'products' }, (c) => productPriceLog(db, c.id()));
