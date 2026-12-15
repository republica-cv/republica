import { hasLocale } from 'next-intl';
import { NextResponse, type NextRequest } from 'next/server';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { FLOW_COOKIE_OPTIONS, GOOGLE_FLOW_COOKIE, newFlow } from '@/lib/auth/google';
import { safeNext } from '@/lib/auth/paths';
import { config } from '@/lib/config';

/**
 * Entrar com Google (ADR-017): guarda o `state`, o PKCE e o `nonce` num cookie httpOnly
 * curto e envia a pessoa para a Google escolher a conta.
 */
export function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const localeParam = query.get('locale');
  const locale = hasLocale(routing.locales, localeParam) ? localeParam : routing.defaultLocale;
  if (!config.googleClientId) {
    const signIn = getPathname({ href: '/entrar', locale });
    return NextResponse.redirect(new URL(signIn, request.nextUrl.origin), { status: 303 });
  }
  const { flow, authorizeUrl } = newFlow(safeNext(query.get('next')), locale);
  const response = NextResponse.redirect(authorizeUrl, { status: 303 });
  response.cookies.set(GOOGLE_FLOW_COOKIE, JSON.stringify(flow), FLOW_COOKIE_OPTIONS);
  return response;
}
