import { DEFAULT_LOCALE, UI_LOCALES } from '@republica/localization';
import { defineRouting } from 'next-intl/routing';

/**
 * Português (pt-PT) sem prefixo: republica.cv/propostas.
 * Outros idiomas com prefixo: republica.cv/en/propostas (docs/localization.md).
 */
export const routing = defineRouting({
  locales: UI_LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'as-needed',
});
