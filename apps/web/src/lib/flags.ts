import 'server-only';
import { createApiClient } from '@republica/api-client';
import { cache } from 'react';
import { authedApi, getAuth } from './auth/server';
import { config } from './config';

/**
 * Feature flags no servidor Next (docs/feature-flags.md). Falha fechada: se a API não
 * responder, todas ficam desligadas. A flag só decide o que se mostra; a autorização
 * continua na API.
 */
export type Flags = Readonly<Record<string, boolean>>;

const off: Flags = {};
export const isFlagOn = (flags: Flags, key: string) => flags[key] === true;

/** Flags para quem não tem sessão: não lê cookies (as páginas continuam em cache, ISR). */
export const getPublicFlags = cache(async (): Promise<Flags> => {
  try {
    const api = createApiClient({
      baseUrl: config.apiUrl,
      requestInit: { next: { revalidate: config.revalidateSeconds } },
    });
    return (await api.flags('web')).flags;
  } catch {
    return off;
  }
});

/**
 * Flags desta pessoa (regras por papel ou percentagem). Lê a sessão: a página deixa de
 * estar em cache. Usar só em páginas privadas ou quando a flag depende de quem pede.
 */
export const getFlags = cache(async (locale: string): Promise<Flags> => {
  if (!(await (await getAuth()).getAccessToken())) return getPublicFlags();
  try {
    return (await (await authedApi(locale)).flags('web')).flags;
  } catch {
    return off;
  }
});
