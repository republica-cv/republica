import { hasAuthCookie, refreshAuthCookies } from '@republica/auth/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { PATH_HEADER } from './lib/auth/paths';
import { AUTH_CONFIG } from './lib/config';

/** Páginas acessíveis sem sessão. */
const PUBLIC_PATHS = ['/entrar'];

/**
 * 1. Sem cookie de sessão: tudo (exceto o login) vai para /entrar, sem chegar a renderizar.
 *    É só um atalho: quem decide o acesso é sempre a API, em cada pedido.
 * 2. Com sessão: renova os tokens antes de expirarem (cookies httpOnly).
 */
export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = hasAuthCookie(request.cookies.getAll().map((c) => c.name));
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = '/entrar';
    url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  const refreshed = signedIn ? await refreshAuthCookies(AUTH_CONFIG, request.cookies) : [];
  // Caminho atual para a porta do painel (regresso depois do login). Sempre definido aqui:
  // um valor enviado pelo navegador é substituído.
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, pathname + search);
  const response = NextResponse.next({ request: { headers } });
  for (const { name, value, options } of refreshed) response.cookies.set(name, value, options);
  return response;
}

export const config = {
  matcher: ['/((?!_next|.*\\..*).*)'],
};
