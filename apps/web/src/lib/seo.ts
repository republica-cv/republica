import { HTML_LANG } from '@republica/localization';
import type { Metadata } from 'next';
import { getPathname } from '@/i18n/navigation';
import { UI_LOCALES } from '@/i18n/locales';

/**
 * Canonical e hreflang de uma página de secção (a mesma página existe em todos os idiomas).
 * Conteúdo (propostas, notícias) é próprio de cada idioma: usar `translations: false`.
 */
export function pageAlternates(
  href: string,
  locale: string,
  { translations = true }: { translations?: boolean } = {},
): Metadata['alternates'] {
  return {
    canonical: getPathname({ href, locale }),
    ...(translations && {
      languages: Object.fromEntries(
        UI_LOCALES.map((l) => [HTML_LANG[l], getPathname({ href, locale: l })]),
      ),
    }),
  };
}

/** Lê um parâmetro de pesquisa simples (ignora repetidos e valores vazios). */
export function searchParam(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const value = params[key];
  const first = Array.isArray(value) ? value[0] : value;
  return first ? first : undefined;
}
