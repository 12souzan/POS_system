import { handler } from '@/server/http';
import { deleteProduct, getProduct, updateProduct } from '@/server/products';

export const dynamic = 'force-dynamic';

/** GET | PATCH | DELETE /api/products/:id */
export const GET = handler({ perm: 'products' }, (c) => getProduct(c.id()));
export const PATCH = handler({ perm: 'products' }, async (c) => updateProduct(c.id(), await c.body()));
export const DELETE = handler({ perm: 'products' }, (c) => deleteProduct(c.id()));
