import { createApiClient } from '@republica/api-client';
import type { UiLocale } from '@republica/localization/locales';
import { useMemo } from 'react';
import { useLocale } from 'use-intl';
import { config } from './config';

/** Cliente da API no idioma da interface (conteúdo e mensagens de erro). */
export function useApi() {
  const locale = useLocale() as UiLocale;
  return useMemo(() => createApiClient({ baseUrl: config.apiUrl, locale }), [locale]);
}
