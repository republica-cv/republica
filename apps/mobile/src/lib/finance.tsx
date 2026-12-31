import { FIRST_ORGANIZATION_SLUG } from '@republica/deep-links';
import type { KeyValueStore } from '@republica/offline';
import {
  financeSummarySchema,
  type FinanceEntry,
  type FinanceSummary,
} from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import kvStore from 'expo-sqlite/kv-store';
import { useLocale } from 'use-intl';
import { isNetworkError, useApi } from './api';
import type { Offline } from './indicators';

/**
 * Transparência no telemóvel (entrega 3.2d): o resumo do ano fica no dispositivo
 * (SQLite) e vê-se sem rede, com a data da cópia. Dados públicos (sem nada da conta).
 */
export const TRANSPARENCY_KEY = ['transparency'] as const;
const SUMMARY_KEY = 'republica.financeSummary.v1';

function saved(raw: string | null): { savedAt: string; data: FinanceSummary } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { savedAt?: unknown; data?: unknown };
    const data = financeSummarySchema.safeParse(v.data);
    return typeof v.savedAt === 'string' && data.success
      ? { savedAt: v.savedAt, data: data.data }
      : null;
  } catch {
    return null;
  }
}

export function useFinanceSummary(store: KeyValueStore = kvStore as KeyValueStore) {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: [...TRANSPARENCY_KEY, 'summary', locale],
    queryFn: async (): Promise<Offline<FinanceSummary>> => {
      try {
        // As contas do Movimento Libertário (as apps passam a ser por organização na 3B.10).
        const data = await api.finance.summary({ organization: FIRST_ORGANIZATION_SLUG });
        await store.setItem(
          SUMMARY_KEY,
          JSON.stringify({ savedAt: new Date().toISOString(), data }),
        );
        return { data, offlineSince: null };
      } catch (e) {
        const cached = isNetworkError(e) ? saved(await store.getItem(SUMMARY_KEY)) : null;
        if (cached) return { data: cached.data, offlineSince: cached.savedAt };
        throw e;
      }
    },
  });
}

/** As entradas mais recentes do ano (só com rede). */
export function useLatestEntries(year: number | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: [...TRANSPARENCY_KEY, 'latest', year],
    queryFn: async (): Promise<FinanceEntry[]> =>
      (
        await api.finance.list({
          organization: FIRST_ORGANIZATION_SLUG,
          ...(year && { year }),
          limit: 10,
        })
      ).data,
    enabled: year !== undefined,
  });
}
