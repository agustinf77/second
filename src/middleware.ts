import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

// Rutas con autenticación propia (secret de webhook / CRON_SECRET) o de NextAuth.
const PUBLIC_PATHS = ['/api/telegram', '/api/auth', '/api/cron'];

export async function middleware(request: NextRequest) {
  // Auth deshabilitada hasta que se configuren las variables de entorno,
  // así el entorno de desarrollo local sigue funcionando sin credenciales.
  if (!process.env.NEXTAUTH_SECRET) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path))) {
    return NextResponse.next();
  }

  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  if (token) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const signInUrl = new URL('/api/auth/signin', request.url);
  signInUrl.searchParams.set('callbackUrl', request.url);
  return NextResponse.redirect(signInUrl);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
