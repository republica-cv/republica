import 'server-only';
import { createApiClient } from '@republica/api-client';
import type { AuthGateway } from '@republica/auth/gateway';
import { createCookieAuthGateway } from '@republica/auth/ssr';
import { DEFAULT_LOCALE, isUiLocale } from '@republica/localization';
import type { Me } from '@republica/validation';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { redirect } from '@/i18n/navigation';
import { config } from '../config';
import { AUTH_CONFIG } from './cookies';
import { signInPath } from './paths';

/**
 * Autenticação no servidor Next (ADR-004): o Supabase só é usado através da
 * AuthGateway e só para autenticação (@republica/auth/ssr). Em Server Components os
 * cookies não podem ser escritos (a renovação é feita no proxy); em Server Actions sim.
 */
export const getAuth = cache(async (): Promise<AuthGateway> => {
  const store = await cookies();
  return createCookieAuthGateway(
    AUTH_CONFIG,
    {
      getAll: () => store.getAll(),
      set: ({ name, value, options }) => store.set(name, value, options),
    },
    (await headers()).get('user-agent'),
  );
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
