import { HTML_LANG } from '@republica/localization';
import { PAGE_LIMIT_MAX } from '@republica/validation';
import type { MetadataRoute } from 'next';
import { postPath } from '@/components/content/items';
import { getPathname } from '@/i18n/navigation';
import { UI_LOCALES } from '@/i18n/locales';
import { routing } from '@/i18n/routing';
import { serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { MAIN_NAV, ORGANIZATION_SECTION_NAV } from '@/lib/navigation';
import { webPath } from '@republica/deep-links';

export const revalidate = 3600;

/** Limite de segurança: no máximo 10 páginas de API por tipo de conteúdo. */
const MAX_PAGES = 10;

async function collect<T>(
  list: (cursor: string | undefined) => Promise<{ data: T[]; nextCursor: string | null }>,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  try {
    for (let i = 0; i < MAX_PAGES; i++) {
      const page = await list(cursor);
      items.push(...page.data);
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
  } catch {
    // API indisponível: o sitemap sai só com as secções (nunca falha).
  }
  return items;
}

/**
 * Secções públicas nos idiomas traduzidos por nós, com hreflang, e o conteúdo em
 * português. Tradução automática nunca entra no sitemap.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const locale = routing.defaultLocale;
  const url = (href: string) => `${config.siteUrl}${getPathname({ href, locale })}`;
  // As secções da plataforma (menu) e as das organizações que já existem (3B.5b).
  const hrefs = [
    ...MAIN_NAV.map((n) => n.href),
    ...Object.values(ORGANIZATION_SECTION_NAV).map((s) => s.href),
  ];
  const sections: MetadataRoute.Sitemap = hrefs.map((href) => ({
    url: url(href),
    changeFrequency: href === '/' ? 'daily' : 'weekly',
    priority: href === '/' ? 1 : 0.7,
    alternates: {
      languages: Object.fromEntries(
        UI_LOCALES.map((l) => [
          HTML_LANG[l],
          `${config.siteUrl}${getPathname({ href, locale: l })}`,
        ]),
      ),
    },
  }));

  const api = serverApi(locale);
  const limit = PAGE_LIMIT_MAX;
  const [proposals, posts, documents] = await Promise.all([
    collect((cursor) => api.proposals.list({ limit, cursor })),
    collect((cursor) => api.posts.list({ limit, cursor })),
    collect((cursor) => api.documents.list({ limit, cursor })),
  ]);
  const entry = (href: string, publishedAt: string | null) => ({
    url: url(href),
    ...(publishedAt && { lastModified: publishedAt }),
    changeFrequency: 'monthly' as const,
    priority: 0.5,
  });

  return [
    ...sections,
    ...proposals.map((p) =>
      entry(
        webPath({ kind: 'proposal', slug: p.slug, organization: p.organization.slug }),
        p.publishedAt,
      ),
    ),
    ...posts.map((p) => entry(postPath(p), p.publishedAt)),
    ...documents.map((d) =>
      entry(
        webPath({ kind: 'document', slug: d.slug, organization: d.organization.slug }),
        d.publishedAt,
      ),
    ),
  ];
}
