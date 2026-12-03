import { NextResponse } from 'next/server';
import { login } from '@/server/auth';
import { badRequest, handler, HttpError } from '@/server/http';

export const dynamic = 'force-dynamic';

/** POST /api/auth/login { email, password } -> { accessToken, user } */
export const POST = handler({ public: true }, async (c) => {
  const { email, password } = await c.body();
  if (!email || !password) throw badRequest('Email and password are required');
  const r = await login(email, password);
  if (!r) throw new HttpError(401, 'Invalid email or password');
  return NextResponse.json(r, { status: 201 });
});
