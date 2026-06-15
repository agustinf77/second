import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAccessConfigured, verifySessionToken, ACCESS_COOKIE } from '@/lib/access';

// Rutas públicas: el flujo de acceso (login/logout + página) y las que tienen
// su propia autenticación (secret de webhook de Telegram / CRON_SECRET).
const PUBLIC_PATHS = ['/login', '/api/access', '/api/telegram', '/api/cron'];

export async function middleware(request: NextRequest) {
  // Gate deshabilitado hasta configurar ACCESS_PASSPHRASE, así el entorno de
  // desarrollo local sigue funcionando sin credenciales.
  if (!isAccessConfigured()) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(path + '/'))) {
    return NextResponse.next();
  }

  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (await verifySessionToken(token)) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const loginUrl = new URL('/login', request.url);
  loginUrl.searchParams.set('from', pathname + request.nextUrl.search);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
