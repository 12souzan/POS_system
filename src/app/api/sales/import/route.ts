import { handler } from '@/server/http';
import { importSales } from '@/server/sales';

export const dynamic = 'force-dynamic';

/** POST /api/sales/import { rows: [...], adjustStock?: boolean } */
export const POST = handler({ perm: 'sales' }, async (c) => {
  const b = await c.body();
  return importSales(b.rows ?? [], !!b.adjustStock, c.user!.id);
});
