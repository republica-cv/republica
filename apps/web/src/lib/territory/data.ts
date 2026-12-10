import 'server-only';
import { ApiClientError } from '@republica/api-client';
import { slugSchema, type ChapterDetail, type Community } from '@republica/validation';
import { cache } from 'react';
import { load, serverApi } from '@/lib/api';

/** O resumo do território (uma vez por pedido: metadados e página). */
export const loadSummary = cache((locale: string) =>
  load(() => serverApi(locale).territorySummary()),
);

/** Uma ilha e, se pedido, um concelho dela; null se não existem. */
export async function findPlace(locale: string, island: string, municipality?: string) {
  const summary = await loadSummary(locale);
  if (!summary.ok) return 'error' as const;
  const region = summary.data.regions.find((r) => r.slug === island);
  if (!region) return null;
  const place = municipality ? region.municipalities.find((m) => m.slug === municipality) : null;
  if (municipality && !place) return null;
  return { summary: summary.data, region, municipality: place };
}

/** Um núcleo publicado (uma vez por pedido); null se não existe. */
export const loadChapter = cache(
  async (locale: string, slug: string): Promise<ChapterDetail | null | 'error'> => {
    if (!slugSchema.safeParse(slug).success) return null;
    try {
      return await serverApi(locale).chapters.get(slug);
    } catch (e) {
      return e instanceof ApiClientError && e.status === 404 ? null : 'error';
    }
  },
);

/** Uma comunidade publicada (uma vez por pedido); null se não existe. */
export const loadCommunity = cache(
  async (locale: string, slug: string): Promise<Community | null | 'error'> => {
    if (!slugSchema.safeParse(slug).success) return null;
    try {
      return await serverApi(locale).communities.get(slug);
    } catch (e) {
      return e instanceof ApiClientError && e.status === 404 ? null : 'error';
    }
  },
);
