import 'server-only';
import { createApiClient } from '@republica/api-client';
import { DEFAULT_LOCALE, isMachineLocale, isUiLocale } from '@republica/localization';
import { config } from './config';

/**
 * Cliente da API para Server Components, com cache ISR do Next.
 * Idiomas automáticos pedem o conteúdo português com `translate=<idioma>`.
 */
export function serverApi(locale: string) {
  const requestInit = { next: { revalidate: config.revalidateSeconds } };
  if (isMachineLocale(locale)) {
    return createApiClient({
      baseUrl: config.apiUrl,
      locale: DEFAULT_LOCALE,
      translate: locale,
      requestInit,
    });
  }
  return createApiClient({
    baseUrl: config.apiUrl,
    locale: isUiLocale(locale) ? locale : DEFAULT_LOCALE,
    requestInit,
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
