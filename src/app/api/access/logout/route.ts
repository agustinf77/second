import { NextResponse } from 'next/server';
import { ACCESS_COOKIE } from '@/lib/access';

export const runtime = 'edge';

// POST /api/access/logout → borra la cookie de sesión.
export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACCESS_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
