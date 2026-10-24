import {
  DEFAULT_LOCALE,
  type Locale,
  MACHINE_LOCALES,
  type MachineLocale,
} from '@republica/validation/constants';

/**
 * Idiomas e os seus nomes, sem traduções nem dependências pesadas: é esta a entrada
 * para componentes do navegador (`@republica/localization/locales`). O index reexporta
 * tudo, por isso o servidor pode continuar a importar de `@republica/localization`.
 */

/**
 * Idiomas com tradução disponível na interface. Os 6 idiomas previstos estão em
 * LOCALES (@republica/validation); um idioma entra aqui só quando a tradução existir
 * e tiver sido revista por uma pessoa (docs/localization.md).
 */
export const UI_LOCALES = ['pt-PT', 'en'] as const satisfies readonly Locale[];
export type UiLocale = (typeof UI_LOCALES)[number];
export { DEFAULT_LOCALE };

export function isUiLocale(value: string): value is UiLocale {
  return (UI_LOCALES as readonly string[]).includes(value);
}

/** Nome de cada idioma no próprio idioma (para o seletor). */
export const LOCALE_NAMES: Record<UiLocale, string> = {
  'pt-PT': 'Português',
  en: 'English',
};

/** Tag BCP 47 para `<html lang>` e Intl. */
export const HTML_LANG: Record<UiLocale, string> = { 'pt-PT': 'pt-PT', en: 'en' };

/**
 * Idiomas por TRADUÇÃO AUTOMÁTICA (Google Cloud Translation), a partir do português.
 * Nunca indexados e sempre com aviso (docs/localization.md). A versão oficial é a portuguesa.
 * A lista vive em @republica/validation (contratos partilhados com a API).
 */
export { MACHINE_LOCALES, type MachineLocale };

export function isMachineLocale(value: string): value is MachineLocale {
  return (MACHINE_LOCALES as readonly string[]).includes(value);
}

/** Código do idioma na API do Google. */
export const GOOGLE_LANGUAGE_CODE: Record<MachineLocale, string> = {
  fr: 'fr',
  es: 'es',
  de: 'de',
  it: 'it',
  nl: 'nl',
  ru: 'ru',
  ar: 'ar',
  zh: 'zh-CN',
};

/** Tag BCP 47 para `<html lang>` (leitores de ecrã, hifenização). */
export const MACHINE_HTML_LANG: Record<MachineLocale, string> = {
  fr: 'fr',
  es: 'es',
  de: 'de',
  it: 'it',
  nl: 'nl',
  ru: 'ru',
  ar: 'ar',
  zh: 'zh-Hans',
};

export const MACHINE_LOCALE_NAMES: Record<MachineLocale, string> = {
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
  it: 'Italiano',
  nl: 'Nederlands',
  ru: 'Русский',
  ar: 'العربية',
  zh: '中文（简体）',
};

/** Termos que nunca se traduzem. */
export const PROTECTED_TERMS = ['REPÚBLICA'] as const;
