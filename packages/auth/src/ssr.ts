import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { AuthGateway } from './gateway';
import { createSupabaseAuthGateway } from './supabase';

/**
 * Autenticação por cookies para apps com servidor (web e admin em Next.js).
 * Os tokens vivem em cookies httpOnly: o JavaScript do navegador nunca os vê.
 * Independente do framework: a app fornece o "frasco" de cookies do pedido.
 */

export interface AuthCookieConfig {
  supabaseUrl: string;
  publishableKey: string;
  /** true em HTTPS (cookies Secure). */
  secure: boolean;
}

export interface CookieToSet {
  name: string;
  value: string;
  options: CookieOptions;
}

export interface CookieJar {
  getAll(): { name: string; value: string }[];
  /** Pode falhar onde não se escrevem cookies (ex.: Server Components): é ignorado. */
  set(cookie: CookieToSet): void;
}

/** httpOnly + SameSite=Lax (CSRF) + Secure fora de localhost (docs/security.md). */
export const authCookieOptions = (secure: boolean): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure,
  path: '/',
});

/** Há cookie de sessão do fornecedor (sb-<ref>-auth-token…)? */
export const hasAuthCookie = (names: string[]) =>
  names.some((n) => n.startsWith('sb-') && n.includes('-auth-token'));

function serverClient(config: AuthCookieConfig, jar: CookieJar, userAgent?: string | null) {
  const options = authCookieOptions(config.secure);
  return createServerClient(config.supabaseUrl, config.publishableKey, {
    cookieOptions: options,
    // O login corre no servidor: o navegador de quem entra identifica a sessão.
    ...(userAgent && { global: { headers: { 'user-agent': userAgent.slice(0, 512) } } }),
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        for (const { name, value, options: o } of list) {
          try {
            jar.set({ name, value, options: { ...o, ...options } });
          } catch {
            // Sem escrita de cookies neste contexto: a renovação é feita no proxy.
          }
        }
      },
    },
  });
}

/** AuthGateway (ADR-004) ligada aos cookies do pedido atual. */
export function createCookieAuthGateway(
  config: AuthCookieConfig,
  jar: CookieJar,
  userAgent?: string | null,
): AuthGateway {
  return createSupabaseAuthGateway(serverClient(config, jar, userAgent));
}

/**
 * Renova a sessão antes de expirar e devolve os cookies a escrever na resposta.
 * Não valida o utilizador: quem decide é sempre a API, em cada pedido.
 */
export async function refreshAuthCookies(
  config: AuthCookieConfig,
  request: { getAll(): { name: string; value: string }[]; set(name: string, value: string): void },
): Promise<CookieToSet[]> {
  const toSet: CookieToSet[] = [];
  if (!config.supabaseUrl) return toSet;
  const client = serverClient(config, {
    getAll: () => request.getAll(),
    set: (cookie) => {
      request.set(cookie.name, cookie.value);
      toSet.push(cookie);
    },
  });
  try {
    await client.auth.getSession();
  } catch {
    // Fornecedor indisponível: a página continua (a API recusará um token expirado).
  }
  return toSet;
}
