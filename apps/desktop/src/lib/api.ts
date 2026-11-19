import { createApiClient } from '@republica/api-client';
import type { UiLocale } from '@republica/localization/locales';
import { useMemo } from 'react';
import { useLocale } from 'use-intl';
import { config } from './config';
import { useSession } from './session';

/**
 * Cliente da API no idioma da interface, com o token da sessão quando existe
 * (a API decide sempre o que cada pedido pode ver ou fazer).
 */
export function useApi() {
  const locale = useLocale() as UiLocale;
  const { getAccessToken } = useSession();
  return useMemo(
    () => createApiClient({ baseUrl: config.apiUrl, locale, getAccessToken }),
    [locale, getAccessToken],
  );
}
