import { handler } from '@/server/http';
import { createProduct, listProducts } from '@/server/products';

export const dynamic = 'force-dynamic';

/** GET /api/products?search=&categoryId=&brandId=&lowStock=1&page=&limit=&all=1 (+ totals)   POST /api/products */
export const GET = handler({ perm: 'products' }, (c) => listProducts(c.query));
export const POST = handler({ perm: 'products' }, async (c) => createProduct(await c.body()));
