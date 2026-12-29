import { type NextRequest, NextResponse } from 'next/server';
import { authPath, needsAccount, safeNext } from '@/lib/paths';
import { parsePreferences, preferencesCookie } from '@/lib/preferences';

const open = /^\/(privacy|account\/(delete|callback|reset)|market\/shared\/[0-9a-f-]{36})$/;

/**
 * Decides only where a visitor starts. It checks that a session cookie exists, not that it is valid:
 * the database checks every request itself, and the page handles an expired session.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url));
  // An email link or Google may land on the site's root instead of the callback page.
  if (pathname === '/' && (request.nextUrl.searchParams.has('code') || request.nextUrl.searchParams.has('error'))) return go(`/account/callback${search}`);
  if (open.test(pathname)) return NextResponse.next();
  const preferences = parsePreferences(request.cookies.get(preferencesCookie)?.value);
  if (!preferences.onboarded) {
    const next = request.nextUrl.searchParams.get('next');
    if (pathname === '/onboarding' || (pathname === '/account/auth' && next === '/account/delete')) return NextResponse.next();
    const wanted = pathname === '/account/auth' ? `${pathname}${search}` : safeNext(pathname === '/' ? null : `${pathname}${search}`);
    return go(`/onboarding?${new URLSearchParams({ next: wanted })}`);
  }
  if (pathname === '/' || pathname === '/start' || pathname === '/onboarding') return go(safeNext(request.nextUrl.searchParams.get('next')));
  if (needsAccount(pathname) && !request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name))) {
    return go(authPath(safeNext(`${pathname}${search}`)));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/|fonts/|branding/|illustrations/|mail/|favicon.ico|robots.txt).*)'] };
