import bcrypt from 'bcryptjs';
import { jwtVerify, SignJWT } from 'jose';
import { db, one } from './db';

export type AuthUser = { id: number; name: string; email: string; isActive: boolean; role: any; permissions: string[] };

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not set in .env');
  return new TextEncoder().encode(s);
};

/** The user as the frontend sees it (no password). */
export const publicUser = (u: any) => ({
  id: u.id, name: u.name, email: u.email, roleName: u.role?.name, permissions: u.role?.permissions ?? [],
});

async function loadUser(where: string, value: any, withPassword = false) {
  return one(db, `
    SELECT u.id, u.name, u.email, u.phone, u."roleId", u."isActive", u."createdAt", u."updatedAt"${withPassword ? ', u.password' : ''},
           row_to_json(r) AS role
    FROM users u LEFT JOIN roles r ON r.id = u."roleId" WHERE ${where}`, [value]);
}

export async function login(email: string, password: string) {
  const user = await loadUser('LOWER(u.email) = LOWER($1)', email ?? '', true);
  // old Laravel hashes start with $2y$ — same algorithm as $2b$
  const hash = String(user?.password ?? '').replace(/^\$2y\$/, '$2b$');
  if (!user || !user.isActive || !(await bcrypt.compare(password ?? '', hash))) return null;
  const token = await new SignJWT({ sub: String(user.id) })
    .setProtectedHeader({ alg: 'HS256' }).setIssuedAt()
    .setExpirationTime(process.env.JWT_EXPIRES_IN || '12h')
    .sign(secret());
  return { accessToken: token, user: publicUser(user) };
}

/** Reads "Authorization: Bearer <token>" and loads the (active) user with his role permissions. */
export async function userFromRequest(req: Request): Promise<AuthUser | null> {
  const m = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  try {
    const { payload } = await jwtVerify(m[1], secret());
    const user = await loadUser('u.id = $1', Number(payload.sub));
    if (!user || !user.isActive) return null;
    return { ...user, permissions: user.role?.permissions ?? [] };
  } catch {
    return null;
  }
}
