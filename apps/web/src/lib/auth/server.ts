import 'server-only';
import { createApiClient } from '@republica/api-client';
import type { AuthGateway } from '@republica/auth/gateway';
import { createSupabaseAuthGateway } from '@republica/auth/supabase';
import { DEFAULT_LOCALE, isUiLocale } from '@republica/localization';
import type { Me } from '@republica/validation';
import { createServerClient } from '@supabase/ssr';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { redirect } from '@/i18n/navigation';
import { config } from '../config';
import { AUTH_COOKIE_OPTIONS } from './cookies';
import { signInPath } from './paths';

/**
 * Autenticação no servidor Next (ADR-004): o Supabase só é usado através da
 * AuthGateway e só para autenticação. Em Server Components os cookies não podem
 * ser escritos (a renovação é feita no proxy); em Server Actions e Route Handlers sim.
 */
export const getAuth = cache(async (): Promise<AuthGateway> => {
  const store = await cookies();
  // O login corre no servidor: o navegador de quem entra identifica a sessão (lista de sessões).
  const userAgent = (await headers()).get('user-agent');
  const client = createServerClient(config.supabaseUrl, config.supabasePublishableKey, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    ...(userAgent && { global: { headers: { 'user-agent': userAgent.slice(0, 512) } } }),
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) {
            store.set(name, value, { ...options, ...AUTH_COOKIE_OPTIONS });
          }
        } catch {
          // Server Component: sem escrita de cookies (o proxy renova a sessão).
        }
      },
    },
  });
  return createSupabaseAuthGateway(client);
});

/** Cliente da API com o token da sessão. Nunca em cache: dados pessoais. */
export async function authedApi(locale: string) {
  const auth = await getAuth();
  return createApiClient({
    baseUrl: config.apiUrl,
    locale: isUiLocale(locale) ? locale : DEFAULT_LOCALE,
    getAccessToken: () => auth.getAccessToken(),
    requestInit: { cache: 'no-store' },
  });
}

/** Conta atual, ou null sem sessão válida (a API decide: token, sessão ativa, papéis). */
export const getMe = cache(async (locale: string): Promise<Me | null> => {
  const auth = await getAuth();
  if (!(await auth.getAccessToken())) return null;
  try {
    return await (await authedApi(locale)).me.get();
  } catch {
    return null;
  }
});

/** Páginas privadas: sem sessão, vai para o login e volta depois. */
export async function requireMe(locale: string, returnTo: string): Promise<Me> {
  const me = await getMe(locale);
  if (!me) redirect({ href: signInPath(returnTo), locale });
  return me as Me;
}
