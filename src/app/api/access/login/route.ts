import { NextResponse } from 'next/server';
import {
  verifyPassphrase,
  createSessionToken,
  isAccessConfigured,
  ACCESS_COOKIE,
  ACCESS_TTL_MS,
} from '@/lib/access';

export const runtime = 'edge';

// POST /api/access/login { passphrase } → setea la cookie de sesión firmada.
export async function POST(request: Request) {
  if (!isAccessConfigured()) {
    return NextResponse.json({ error: 'Control de acceso no configurado' }, { status: 503 });
  }

  let passphrase = '';
  try {
    const body = await request.json();
    passphrase = typeof body?.passphrase === 'string' ? body.passphrase : '';
  } catch {
    return NextResponse.json({ error: 'Body inválido' }, { status: 400 });
  }

  if (!verifyPassphrase(passphrase)) {
    return NextResponse.json({ error: 'Clave incorrecta' }, { status: 401 });
  }

  const token = await createSessionToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACCESS_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(ACCESS_TTL_MS / 1000),
  });
  return response;
}
