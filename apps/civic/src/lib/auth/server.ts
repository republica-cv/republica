import 'server-only';
import { createApiClient } from '@republica/api-client';
import type { AuthGateway } from '@republica/auth/gateway';
import { DEFAULT_LOCALE, isUiLocale } from '@republica/localization';
import { createCookieAuthGateway } from '@republica/auth/ssr';
import type { Me } from '@republica/validation';
import { cookies, headers } from 'next/headers';
import { getLocale } from 'next-intl/server';
import { cache } from 'react';
import { AUTH_CONFIG, config } from '../config';

/**
 * Autenticação no servidor (ADR-004): o Supabase só é usado através da AuthGateway e só
 * para autenticação. Em Server Components os cookies não podem ser escritos (a renovação
 * é feita no proxy); em Server Actions sim.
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

/** Cliente da API com o token da sessão (ou sem token: a API responde como ao público). */
export async function authedApi() {
  const auth = await getAuth();
  const locale = await getLocale();
  return createApiClient({
    baseUrl: config.apiUrl,
    locale: isUiLocale(locale) ? locale : DEFAULT_LOCALE,
    getAccessToken: () => auth.getAccessToken(),
    requestInit: { cache: 'no-store' },
  });
}

/** Conta atual, ou null sem sessão válida (a API decide: token, sessão ativa, papéis). */
export const getMe = cache(async (): Promise<Me | null> => {
  const auth = await getAuth();
  if (!(await auth.getAccessToken())) return null;
  try {
    return await (await authedApi()).me.get();
  } catch {
    return null;
  }
});

export type Loaded<T> = { ok: true; data: T } | { ok: false };

/** Um pedido que pode falhar sem rebentar a página (a secção mostra o erro). */
export async function load<T>(request: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { ok: true, data: await request() };
  } catch {
    return { ok: false };
  }
}

/**
 * Feature flags desta pessoa. Falha fechada: se a API não responder, ficam desligadas.
 * Só decidem o que se mostra; a autorização continua na API.
 */
export const getFlags = cache(async (): Promise<Readonly<Record<string, boolean>>> => {
  try {
    return (await (await authedApi()).flags('web')).flags;
  } catch {
    return {};
  }
});
