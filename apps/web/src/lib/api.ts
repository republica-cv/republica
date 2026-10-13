import 'server-only';
import { createApiClient } from '@republica/api-client';
import type { Locale } from '@republica/validation';
import { config } from './config';

/** Cliente da API para Server Components, com cache ISR do Next. */
export function serverApi(locale: Locale) {
  return createApiClient({
    baseUrl: config.apiUrl,
    locale,
    requestInit: { next: { revalidate: config.revalidateSeconds } },
  });
}

export type Loaded<T> = { ok: true; data: T } | { ok: false };

/**
 * Executa um pedido sem rebentar a página: se a API falhar, a secção mostra o
 * estado de erro e o resto da página continua a funcionar.
 */
export async function load<T>(request: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { ok: true, data: await request() };
  } catch {
    return { ok: false };
  }
}
