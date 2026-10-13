import { HTML_LANG } from '@republica/localization';
import type { MetadataRoute } from 'next';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { config } from '@/lib/config';
import { MAIN_NAV } from '@/lib/navigation';

/** Páginas públicas em todos os idiomas, com hreflang. Conteúdo (propostas…) entra na 1.7. */
export default function sitemap(): MetadataRoute.Sitemap {
  return MAIN_NAV.map(({ href }) => ({
    url: `${config.siteUrl}${getPathname({ href, locale: routing.defaultLocale })}`,
    changeFrequency: href === '/' ? 'daily' : 'weekly',
    priority: href === '/' ? 1 : 0.7,
    alternates: {
      languages: Object.fromEntries(
        routing.locales.map((l) => [
          HTML_LANG[l],
          `${config.siteUrl}${getPathname({ href, locale: l })}`,
        ]),
      ),
    },
  }));
}
