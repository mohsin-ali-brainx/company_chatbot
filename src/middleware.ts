import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/constants';

const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/design-system'];
const AUTH_PATHS = ['/login', '/register', '/forgot-password'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;

  const isPublic = PUBLIC_PATHS.some((path) => pathname.startsWith(path));
  const isAuthPage = AUTH_PATHS.some((path) => pathname.startsWith(path));

  if (pathname === '/') {
    const destination = token ? '/chat' : '/login';
    return NextResponse.redirect(new URL(destination, request.url));
  }

  if (!token && !isPublic) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (token && isAuthPage) {
    return NextResponse.redirect(new URL('/chat', request.url));
  }

  return NextResponse.next();
}

export const config = {
  // `embed` (public widget page) and `widget.js` (loader script) must stay public —
  // they are consumed anonymously from third-party sites, never behind the auth gate.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|socket.io|embed|widget.js).*)'],
};
