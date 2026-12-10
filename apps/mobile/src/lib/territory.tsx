import type { KeyValueStore } from '@republica/offline';
import {
  chapterSchema,
  communitySchema,
  territorySummarySchema,
  type Chapter,
  type ChapterDetail,
  type Community,
  type TerritorySummary,
} from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import kvStore from 'expo-sqlite/kv-store';
import { useLocale } from 'use-intl';
import { isNetworkError, useApi } from './api';
import type { Offline } from './indicators';

/**
 * Território e Diáspora no telemóvel (entrega 3.3d), também sem rede: o resumo das ilhas,
 * os núcleos e as comunidades publicados ficam no dispositivo (SQLite) e veem-se sem
 * ligação, com a data da cópia. Dados públicos, sem pessoas (só funções e email genérico).
 */
export const TERRITORY_KEY = ['territory'] as const;
const STORE_KEY = 'republica.territory.v1';

export interface TerritoryData {
  summary: TerritorySummary;
  chapters: Chapter[];
  communities: Community[];
}

const chapters = chapterSchema.array();
const communities = communitySchema.array();

/** A cópia local, validada com o mesmo contrato (uma versão antiga ou estragada ignora-se). */
function saved(raw: string | null): { savedAt: string; data: TerritoryData } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as {
      savedAt?: unknown;
      data?: { summary?: unknown; chapters?: unknown; communities?: unknown };
    };
    const summary = territorySummarySchema.safeParse(v.data?.summary);
    const c = chapters.safeParse(v.data?.chapters);
    const k = communities.safeParse(v.data?.communities);
    return typeof v.savedAt === 'string' && summary.success && c.success && k.success
      ? {
          savedAt: v.savedAt,
          data: { summary: summary.data, chapters: c.data, communities: k.data },
        }
      : null;
  } catch {
    return null;
  }
}

export function useTerritory(store: KeyValueStore = kvStore as KeyValueStore) {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: [...TERRITORY_KEY, 'all', locale],
    queryFn: async (): Promise<Offline<TerritoryData>> => {
      try {
        const [summary, chapterList, communityList] = await Promise.all([
          api.territorySummary(),
          api.chapters.list(),
          api.communities.list(),
        ]);
        const data = { summary, chapters: chapterList.data, communities: communityList.data };
        await store.setItem(STORE_KEY, JSON.stringify({ savedAt: new Date().toISOString(), data }));
        return { data, offlineSince: null };
      } catch (e) {
        const cached = isNetworkError(e) ? saved(await store.getItem(STORE_KEY)) : null;
        if (cached) return { data: cached.data, offlineSince: cached.savedAt };
        throw e;
      }
    },
  });
}

/**
 * Um núcleo com o que acontece no seu concelho. Sem rede, o núcleo guardado (sem eventos,
 * propostas nem oportunidades, que só se veem com ligação).
 */
export function useChapter(slug: string, store: KeyValueStore = kvStore as KeyValueStore) {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: [...TERRITORY_KEY, 'chapter', slug, locale],
    queryFn: async (): Promise<Offline<ChapterDetail>> => {
      try {
        return { data: await api.chapters.get(slug), offlineSince: null };
      } catch (e) {
        const cached = isNetworkError(e) ? saved(await store.getItem(STORE_KEY)) : null;
        const chapter = cached?.data.chapters.find((c) => c.slug === slug);
        if (cached && chapter) {
          return {
            data: { ...chapter, events: [], proposals: [], opportunities: [] },
            offlineSince: cached.savedAt,
          };
        }
        throw e;
      }
    },
  });
}

/** Uma comunidade da diáspora; sem rede, a guardada. */
export function useCommunity(slug: string, store: KeyValueStore = kvStore as KeyValueStore) {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: [...TERRITORY_KEY, 'community', slug, locale],
    queryFn: async (): Promise<Offline<Community>> => {
      try {
        return { data: await api.communities.get(slug), offlineSince: null };
      } catch (e) {
        const cached = isNetworkError(e) ? saved(await store.getItem(STORE_KEY)) : null;
        const community = cached?.data.communities.find((c) => c.slug === slug);
        if (cached && community) return { data: community, offlineSince: cached.savedAt };
        throw e;
      }
    },
  });
}
