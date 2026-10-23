import { DEFAULT_LOCALE, type Locale } from '@republica/validation';
import en from '../messages/en.json' with { type: 'json' };
import ptPT from '../messages/pt-PT.json' with { type: 'json' };

/**
 * Idiomas com tradução disponível na interface. Os 6 idiomas previstos estão em
 * LOCALES (@republica/validation); um idioma entra aqui só quando a tradução existir
 * e tiver sido revista por uma pessoa (docs/localization.md).
 */
export const UI_LOCALES = ['pt-PT', 'en'] as const satisfies readonly Locale[];
export type UiLocale = (typeof UI_LOCALES)[number];
export { DEFAULT_LOCALE };

/** Estado da tradução: o inglês é um rascunho até ser revisto por um tradutor. */
export const TRANSLATION_STATUS: Record<UiLocale, 'reviewed' | 'draft'> = {
  'pt-PT': 'reviewed',
  en: 'draft',
};

export type Messages = typeof ptPT;

const MESSAGES: Record<UiLocale, Messages> = { 'pt-PT': ptPT, en };

export function isUiLocale(value: string): value is UiLocale {
  return (UI_LOCALES as readonly string[]).includes(value);
}

export function getMessages(locale: string): Messages {
  return MESSAGES[isUiLocale(locale) ? locale : DEFAULT_LOCALE];
}

/** Nome de cada idioma no próprio idioma (para o seletor). */
export const LOCALE_NAMES: Record<UiLocale, string> = {
  'pt-PT': 'Português',
  en: 'English',
};

/** Tag BCP 47 para `<html lang>` e Intl. */
export const HTML_LANG: Record<UiLocale, string> = { 'pt-PT': 'pt-PT', en: 'en' };

export {
  applyMessageTranslations,
  fromTranslatedHtml,
  GOOGLE_LANGUAGE_CODE,
  isMachineLocale,
  MACHINE_HTML_LANG,
  MACHINE_LOCALE_NAMES,
  MACHINE_LOCALES,
  PROTECTED_TERMS,
  toTranslatableHtml,
  translatableTexts,
  type MachineLocale,
} from './machine';
export { PREPARED_LOCALES, translationCoverage, type PreparedLocale } from './prepared';
export { formatFileSize } from './format';
