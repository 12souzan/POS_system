import { handler } from '@/server/http';
import { receivePurchase } from '@/server/purchases';

export const dynamic = 'force-dynamic';

/** POST /api/purchases/:id/receive — ordered/pending purchase arrives: stock goes up */
export const POST = handler({ perm: 'purchases' }, (c) => receivePurchase(c.id()));
