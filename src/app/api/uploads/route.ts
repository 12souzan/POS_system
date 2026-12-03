import { handler } from '@/server/http';
import { saveUpload } from '@/server/uploads';

export const dynamic = 'force-dynamic';

/** POST /api/uploads (multipart field "file") -> { url: "/uploads/files/xxx.jpg" }. Any logged-in user. */
export const POST = handler({}, async (c) => saveUpload(await c.req.formData()));
