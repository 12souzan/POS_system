import { handler } from '@/server/http';
import { getSettings, updateSettings } from '@/server/settings';

export const dynamic = 'force-dynamic';

/** GET /api/settings is PUBLIC (login page & printed invoices need the name/logo).  PUT needs settings-edit. */
export const GET = handler({ public: true }, () => getSettings());
export const PUT = handler({ perm: 'settings' }, async (c) => updateSettings(await c.body()));
