import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from 'next/server';

const SESSION_HINT_COOKIE = 'auth_session';
const AUTH_ROUTES = new Set(['/login', '/register']);
/** Opened from an email or the sign-in page, also by a signed-in user. */
const LINK_ROUTES = new Set([
  '/forgot-password',
  '/reset-password',
  '/confirm-email',
]);

/**
 * Online, the browser only talks to the web app, so the sign-in cookies belong
 * to one site. The API believes the visitor's address because of the secret.
 */
function passToApi(request: NextRequest, apiUrl: string) {
  const { pathname, search } = request.nextUrl;
  const headers = new Headers(request.headers);
  // Vercel sets this header itself and drops what the visitor sent.
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0].trim();
  headers.set('x-visitor-ip', visitor ?? '');
  headers.set('x-proxy-secret', process.env.PROXY_SECRET ?? '');
  return NextResponse.rewrite(new URL(pathname + search, apiUrl), {
    request: { headers },
  });
}

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname, search } = request.nextUrl;
  const { API_URL } = process.env;
  if (API_URL && pathname.startsWith('/api')) {
    return passToApi(request, API_URL);
  }

  const hasSession = request.cookies.has(SESSION_HINT_COOKIE);

  if (pathname.startsWith('/dashboard') && !hasSession) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname + search);
    return NextResponse.redirect(loginUrl);
  }

  if (AUTH_ROUTES.has(pathname) && hasSession) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  if (API_URL && (AUTH_ROUTES.has(pathname) || LINK_ROUTES.has(pathname))) {
    // The free API sleeps when unused and takes a minute to wake up. It can
    // start while the visitor is still typing.
    event.waitUntil(fetch(new URL('/api', API_URL)).catch(() => {}));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/api/:path*',
    '/dashboard/:path*',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/confirm-email',
  ],
};
