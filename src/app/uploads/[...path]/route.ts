import fs from 'node:fs/promises';
import path from 'node:path';
import { mimeOf, UPLOAD_DIR } from '@/server/uploads';

export const dynamic = 'force-dynamic';

/** GET /uploads/product/x.jpg, /uploads/files/x.jpg — product photos (public, like before). */
export async function GET(_req: Request, context: { params: any }) {
  const parts: string[] = (await context.params).path ?? [];
  const file = path.resolve(UPLOAD_DIR, ...parts);
  if (!file.startsWith(UPLOAD_DIR + path.sep)) return new Response('Not found', { status: 404 });
  try {
    const data = await fs.readFile(file);
    return new Response(data, { headers: { 'Content-Type': mimeOf(file), 'Cache-Control': 'public, max-age=86400' } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
