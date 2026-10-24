import {
  DEFAULT_LOCALE,
  HTML_LANG,
  isMachineLocale,
  isUiLocale,
  MACHINE_HTML_LANG,
  MACHINE_LOCALES,
  UI_LOCALES,
} from '@republica/localization/locales';

/**
 * Dois grupos de idiomas (docs/localization.md):
 * - UI_LOCALES: traduzidos por nós (pt-PT base, en), indexados, com hreflang;
 * - MACHINE_LOCALES: tradução automática a partir do português, nunca indexados.
 */
export const ALL_LOCALES = [...UI_LOCALES, ...MACHINE_LOCALES] as const;
export type AppLocale = (typeof ALL_LOCALES)[number];

export { DEFAULT_LOCALE, isMachineLocale, isUiLocale, MACHINE_LOCALES, UI_LOCALES };

export function htmlLang(locale: string): string {
  if (isUiLocale(locale)) return HTML_LANG[locale];
  if (isMachineLocale(locale)) return MACHINE_HTML_LANG[locale];
  return HTML_LANG[DEFAULT_LOCALE];
}
