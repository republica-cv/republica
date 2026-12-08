import type { KeyValueStore } from '@republica/offline';
import {
  indicatorSchema,
  indicatorSummarySchema,
  type Indicator,
  type IndicatorSummary,
} from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import kvStore from 'expo-sqlite/kv-store';
import { useLocale } from 'use-intl';
import { isNetworkError, useApi } from './api';

/**
 * Observatório no telemóvel (entrega 3.1d), também sem rede: a lista e cada indicador
 * aberto ficam no dispositivo (SQLite); sem ligação, mostra-se a cópia com a data. Dados
 * públicos (sem nada da conta): a cópia fica mesmo depois de sair da sessão.
 */
export const OBSERVATORY_KEY = ['observatory'] as const;
const LIST_KEY = 'republica.indicators.v1';
const DETAIL_KEY = 'republica.indicatorDetails.v1';
/** Indicadores abertos guardados (os mais recentes). */
const DETAILS_MAX = 30;

export interface Offline<T> {
  data: T;
  /** Hora da cópia local, quando veio do dispositivo (sem rede); senão, null. */
  offlineSince: string | null;
}

type Saved<T> = { savedAt: string; data: T };
const summaries = indicatorSummarySchema.array();

/** A cópia local, validada com o mesmo contrato (uma versão antiga ou estragada ignora-se). */
function json(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function savedList(raw: string | null): Saved<IndicatorSummary[]> | null {
  const v = json(raw) as { savedAt?: unknown; data?: unknown } | null;
  const data = summaries.safeParse(v?.data);
  return v && typeof v.savedAt === 'string' && data.success
    ? { savedAt: v.savedAt, data: data.data }
    : null;
}

function savedDetails(raw: string | null): Record<string, Saved<Indicator>> {
  const v = json(raw);
  if (!v || typeof v !== 'object') return {};
  const out: Record<string, Saved<Indicator>> = {};
  for (const [slug, entry] of Object.entries(v as Record<string, unknown>)) {
    const e = entry as { savedAt?: unknown; data?: unknown } | null;
    const data = indicatorSchema.safeParse(e?.data);
    if (e && typeof e.savedAt === 'string' && data.success) {
      out[slug] = { savedAt: e.savedAt, data: data.data };
    }
  }
  return out;
}

export function useIndicators(store: KeyValueStore = kvStore as KeyValueStore) {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: [...OBSERVATORY_KEY, 'list', locale],
    queryFn: async (): Promise<Offline<IndicatorSummary[]>> => {
      try {
        const { data } = await api.indicators.list();
        await store.setItem(LIST_KEY, JSON.stringify({ savedAt: new Date().toISOString(), data }));
        return { data, offlineSince: null };
      } catch (e) {
        const cached = isNetworkError(e) ? savedList(await store.getItem(LIST_KEY)) : null;
        if (cached) return { data: cached.data, offlineSince: cached.savedAt };
        throw e;
      }
    },
  });
}

export function useIndicator(slug: string, store: KeyValueStore = kvStore as KeyValueStore) {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: [...OBSERVATORY_KEY, 'indicator', slug, locale],
    queryFn: async (): Promise<Offline<Indicator>> => {
      const all = savedDetails(await store.getItem(DETAIL_KEY));
      try {
        const data = await api.indicators.get(slug);
        // O mais recente primeiro; ficam só os últimos DETAILS_MAX.
        const fresh: Saved<Indicator> = { savedAt: new Date().toISOString(), data };
        const kept = [
          [slug, fresh] as const,
          ...Object.entries(all).filter(([key]) => key !== slug),
        ].slice(0, DETAILS_MAX);
        await store.setItem(DETAIL_KEY, JSON.stringify(Object.fromEntries(kept)));
        return { data, offlineSince: null };
      } catch (e) {
        const cached = isNetworkError(e) ? all[slug] : undefined;
        if (cached) return { data: cached.data, offlineSince: cached.savedAt };
        throw e;
      }
    },
  });
}
