import { DEFAULT_LOCALE } from '@republica/localization/locales';
import { defineRouting } from 'next-intl/routing';
import { ALL_LOCALES } from './locales';

/**
 * Português (pt-PT) sem prefixo: republica.cv/propostas.
 * Outros idiomas com prefixo: /en/propostas (nosso) e /fr/propostas (automático).
 * A deteção pelo navegador é feita no proxy, e só para idiomas traduzidos por nós.
 */
export const routing = defineRouting({
  locales: ALL_LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'as-needed',
  localeDetection: false,
});
