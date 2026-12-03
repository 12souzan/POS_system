import { NextRequest, NextResponse } from 'next/server';
import { AuthUser, userFromRequest } from './auth';

/** Throw this anywhere in an API route: it becomes { statusCode, message } with that HTTP status. */
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const badRequest = (m: string) => new HttpError(400, m);
export const notFound = (m = 'Record not found') => new HttpError(404, m);

export type Ctx = {
  req: NextRequest;
  params: Record<string, string>;
  query: URLSearchParams;
  user: AuthUser | null;
  /** JSON body ({} when empty) */
  body: () => Promise<any>;
  /** a numeric route param, e.g. id('id') -> 12 (400 when not a number) */
  id: (name?: string) => number;
};

// Permission names follow the old system: "products-index", "sales-add", ...
const ACTION: Record<string, string> = { GET: 'index', POST: 'add', PATCH: 'edit', PUT: 'edit', DELETE: 'delete' };

/**
 * Wraps a route.ts handler:
 *  - checks the Bearer token (unless `public`)
 *  - checks the permission `<perm>-<action>` (action from the HTTP method), like the old PermissionsGuard
 *  - returns the result as JSON and turns errors into proper HTTP errors
 */
export function handler(opts: { perm?: string; public?: boolean }, fn: (c: Ctx) => Promise<any>) {
  return async (req: NextRequest, context?: { params?: any }) => {
    try {
      const params: Record<string, string> = (await context?.params) ?? {};
      let user: AuthUser | null = null;
      if (!opts.public) {
        user = await userFromRequest(req);
        if (!user) throw new HttpError(401, 'Unauthorized');
        if (opts.perm) {
          const perms = user.permissions;
          if (!perms.includes('*') && !perms.includes(`${opts.perm}-${ACTION[req.method] ?? 'index'}`)) {
            throw new HttpError(403, 'You do not have permission to do this');
          }
        }
      }
      let cached: any;
      const ctx: Ctx = {
        req, params, user, query: req.nextUrl.searchParams,
        body: async () => (cached ??= await req.json().catch(() => ({})) ?? {}),
        id: (name = 'id') => {
          const v = params[name];
          if (!/^\d+$/.test(String(v))) throw badRequest('Validation failed (numeric string is expected)');
          return +v;
        },
      };
      const out = await fn(ctx);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? {}, { status: req.method === 'POST' ? 201 : 200 });
    } catch (e: any) {
      return errorResponse(e);
    }
  };
}

function errorResponse(e: any) {
  if (e instanceof HttpError) return NextResponse.json({ statusCode: e.status, message: e.message }, { status: e.status });
  // PostgreSQL errors that are the user's fault
  if (e?.code === '23505') return NextResponse.json({ statusCode: 400, message: `Already exists: ${e.detail ?? e.message}` }, { status: 400 });
  if (e?.code === '23503') {
    const msg = /still referenced/.test(e.detail ?? '') ? 'Cannot delete: it is used by other records (invoices, products...)' : `Invalid reference: ${e.detail ?? e.message}`;
    return NextResponse.json({ statusCode: 400, message: msg }, { status: 400 });
  }
  if (e?.code === '23502') return NextResponse.json({ statusCode: 400, message: `Missing value: ${e.column ?? e.message}` }, { status: 400 });
  if (e?.code === '22P02') return NextResponse.json({ statusCode: 400, message: `Invalid value: ${e.message}` }, { status: 400 });
  console.error(e);
  return NextResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 });
}

/** ?page=&limit=&all= -> { page, limit, offset } (same limits as the old API) */
export function paging(query: URLSearchParams, maxAll = 1000) {
  const page = Math.max(parseInt(query.get('page') ?? '') || 1, 1);
  const limit = query.get('all') ? maxAll : Math.min(parseInt(query.get('limit') ?? '') || 20, 200);
  return { page, limit, offset: (page - 1) * limit };
}
