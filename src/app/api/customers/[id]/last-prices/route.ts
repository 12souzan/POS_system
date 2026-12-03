import { db } from '@/server/db';
import { handler } from '@/server/http';
import { lastPrices } from '@/server/pricing';

export const dynamic = 'force-dynamic';

/** GET /api/customers/:id/last-prices -> [{ productId, price, date, invoice }] what he paid last time for each product */
export const GET = handler({ perm: 'customers' }, (c) => lastPrices(db, c.id()));
