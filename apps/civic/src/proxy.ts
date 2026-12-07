import { hasAuthCookie, refreshAuthCookies } from '@republica/auth/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_CONFIG, config as civic } from './lib/config';
import { contentSecurityPolicy } from './lib/csp';

/**
 * Em cada página: um nonce novo para a CSP e, com sessão, a renovação dos tokens antes de
 * expirarem (cookies httpOnly). Sem sessão, as páginas abrem na mesma (consultas
 * públicas); quem decide o acesso é sempre a API.
 */
export default async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = contentSecurityPolicy(nonce, {
    dev: process.env.NODE_ENV === 'development',
    https: civic.civicUrl.startsWith('https://'),
  });

  const signedIn = hasAuthCookie(request.cookies.getAll().map((c) => c.name));
  const refreshed = signedIn ? await refreshAuthCookies(AUTH_CONFIG, request.cookies) : [];

  // O Next lê o nonce do cabeçalho CSP do pedido e aplica-o aos seus scripts.
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  for (const { name, value, options } of refreshed) response.cookies.set(name, value, options);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|.*\\..*).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
