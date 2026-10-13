import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { ALL_LOCALES, DEFAULT_LOCALE, UI_LOCALES } from './i18n/locales';
import { routing } from './i18n/routing';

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
 */
export default function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split('/')[1] ?? '';
  const hasPrefix = (ALL_LOCALES as readonly string[]).includes(first);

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
  return intl(request);
}

export const config = {
  // Tudo exceto ficheiros internos, ficheiros com extensão e a API.
  matcher: ['/((?!_next|_vercel|api|.*\\..*).*)'],
};
