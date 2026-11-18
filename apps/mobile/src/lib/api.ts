import { ApiClientError, createApiClient } from '@republica/api-client';
import type { UiLocale } from '@republica/localization/locales';
import { useMemo } from 'react';
import { useLocale } from 'use-intl';
import { config } from './config';

/** Cliente da API no idioma da interface (conteúdo e mensagens de erro). */
export function useApi() {
  const locale = useLocale() as UiLocale;
  return useMemo(() => createApiClient({ baseUrl: config.apiUrl, locale }), [locale]);
}

/** O pedido falhou por falta de rede (e não por um erro da API). */
export const isNetworkError = (error: unknown) =>
  error instanceof ApiClientError && error.code === 'NETWORK_ERROR';

/** A API respondeu 404: o conteúdo não existe ou deixou de ser público. */
export const isNotFound = (error: unknown) =>
  error instanceof ApiClientError && error.status === 404;
