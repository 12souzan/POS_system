import { publicUser } from '@/server/auth';
import { handler } from '@/server/http';

export const dynamic = 'force-dynamic';

/** GET /api/auth/me -> the logged-in user and his permissions */
export const GET = handler({}, async (c) => publicUser(c.user));
