import { HTML_LANG } from '@republica/localization';
import type { MetadataRoute } from 'next';
import { getPathname } from '@/i18n/navigation';
import { UI_LOCALES } from '@/i18n/locales';
import { routing } from '@/i18n/routing';
import { config } from '@/lib/config';
import { MAIN_NAV } from '@/lib/navigation';

/** Páginas públicas nos idiomas traduzidos por nós, com hreflang (nunca tradução automática). */
export default function sitemap(): MetadataRoute.Sitemap {
  return MAIN_NAV.map(({ href }) => ({
    url: `${config.siteUrl}${getPathname({ href, locale: routing.defaultLocale })}`,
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
}
