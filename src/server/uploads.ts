import fs from 'node:fs/promises';
import path from 'node:path';
import { badRequest } from './http';

/** Where photos are saved. Served back by src/app/uploads/[...path]/route.ts at /uploads/... */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads');

const MIME: Record<string, string> = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
};
export const mimeOf = (file: string) => MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';

/** Saves the "file" field of a multipart form into uploads/files and returns its public url. */
export async function saveUpload(form: FormData) {
  const file = form.get('file');
  if (!file || typeof file === 'string') throw badRequest('No file received');
  if (!/^image\/(png|jpe?g|webp|gif|svg\+xml)$/.test(file.type)) throw badRequest('Only images are allowed');
  if (file.size > 8 * 1024 * 1024) throw badRequest('File too large (max 8 MB)');
  const ext = (path.extname(file.name || '').toLowerCase() || '.jpg').replace(/[^.a-z0-9]/g, '');
  const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
  const dir = path.join(UPLOAD_DIR, 'files');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return { url: `/uploads/files/${name}` };
}
