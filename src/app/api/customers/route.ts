import { collection, RES } from '@/server/crud';
import { listCustomers } from '@/server/customers';

export const dynamic = 'force-dynamic';

/** GET /api/customers (with invoices / billed / paid / due per customer)   POST /api/customers */
const r = collection(RES.customers, (c) => listCustomers(c.query));
export const GET = r.GET;
export const POST = r.POST;
