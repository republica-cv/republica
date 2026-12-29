import { hasAuthCookie, refreshAuthCookies } from '@republica/auth/ssr';
import { legacyPath } from '@republica/deep-links';
import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { ALL_LOCALES, DEFAULT_LOCALE, UI_LOCALES } from './i18n/locales';
import { routing } from './i18n/routing';
import { AUTH_CONFIG, SESSION_HINT_COOKIE, SESSION_HINT_OPTIONS } from './lib/auth/cookies';

const intl = createMiddleware(routing);
const COOKIE = 'NEXT_LOCALE';

/** Idioma traduzido por nós preferido pelo navegador (nunca um idioma automático). */
function preferredUiLocale(acceptLanguage: string | null): string {
  const ranked = (acceptLanguage ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', q = 'q=1'] = part.trim().split(';');
      return { tag: tag.toLowerCase(), q: Number(q.split('=')[1] ?? 1) || 0 };
    })
    .filter((x) => x.tag)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const match = UI_LOCALES.find(
      (l) => l.toLowerCase() === tag || l.split('-')[0] === tag.split('-')[0],
    );
    if (match) return match;
  }
  return DEFAULT_LOCALE;
}

/**
 * Next 16: "proxy" (antes "middleware").
 * 1. Caminhos sem prefixo (português): se o utilizador já escolheu outro idioma (cookie),
 *    ou, na primeira visita, se o navegador prefere um idioma TRADUZIDO POR NÓS, redireciona.
 *    Idiomas automáticos nunca são escolhidos sem pedido explícito.
 * 2. O resto é tratado pelo next-intl.
 * 3. Com sessão iniciada, renova os tokens (cookies httpOnly) antes de expirarem.
 */
export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split('/')[1] ?? '';
  const hasPrefix = (ALL_LOCALES as readonly string[]).includes(first);

  // Endereços de antes da 3B.5c (propostas, notícias, agenda, transparência, adesão…):
  // passaram para dentro da organização n.º 1. Redirecionamento permanente, no mesmo idioma.
  const localePrefix = hasPrefix ? `/${first}` : '';
  const moved = legacyPath(pathname.slice(localePrefix.length) || '/');
  if (moved) {
    const url = request.nextUrl.clone();
    url.pathname = `${localePrefix}${moved}`;
    return NextResponse.redirect(url, 308);
  }

  if (!hasPrefix) {
    const cookie = request.cookies.get(COOKIE)?.value;
    const target =
      cookie && (ALL_LOCALES as readonly string[]).includes(cookie)
        ? cookie
        : preferredUiLocale(request.headers.get('accept-language'));
    if (target !== DEFAULT_LOCALE) {
      const url = request.nextUrl.clone();
      url.pathname = `/${target}${pathname === '/' ? '' : pathname}`;
      url.search = search;
      return NextResponse.redirect(url);
    }
  }
  // A renovação vem primeiro: a página recebe já os tokens novos neste pedido.
  const signedIn = hasAuthCookie(request.cookies.getAll().map((c) => c.name));
  const refreshed = signedIn ? await refreshAuthCookies(AUTH_CONFIG, request.cookies) : null;
  const response = intl(request);
  // Sinal da interface sempre coerente com a existência de sessão.
  const hint = request.cookies.has(SESSION_HINT_COOKIE);
  if (signedIn && !hint) response.cookies.set(SESSION_HINT_COOKIE, '1', SESSION_HINT_OPTIONS);
  if (!signedIn && hint) response.cookies.delete(SESSION_HINT_COOKIE);
  if (refreshed) {
    for (const { name, value, options } of refreshed) {
      response.cookies.set(name, value, options);
    }
    // Respostas de quem tem sessão nunca ficam em caches partilhadas.
    response.headers.set('cache-control', 'private, no-store');
  }
  return response;
}

export const config = {
  // Tudo exceto ficheiros internos, ficheiros com extensão, a API e o retorno do login.
  matcher: ['/((?!_next|_vercel|api|auth/|.*\\..*).*)'],
};
