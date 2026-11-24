import en from '../messages/en.json' with { type: 'json' };
import ptPT from '../messages/pt-PT.json' with { type: 'json' };

import { DEFAULT_LOCALE, isUiLocale, type UiLocale } from './locales';

/** Estado da tradução: o inglês é um rascunho até ser revisto por um tradutor. */
export const TRANSLATION_STATUS: Record<UiLocale, 'reviewed' | 'draft'> = {
  'pt-PT': 'reviewed',
  en: 'draft',
};

export type Messages = typeof ptPT;

const MESSAGES: Record<UiLocale, Messages> = { 'pt-PT': ptPT, en };

export function getMessages(locale: string): Messages {
  return MESSAGES[isUiLocale(locale) ? locale : DEFAULT_LOCALE];
}

export * from './locales';
export {
  applyMessageTranslations,
  fromTranslatedHtml,
  toTranslatableHtml,
  translatableTexts,
} from './machine';
export { PREPARED_LOCALES, translationCoverage, type PreparedLocale } from './prepared';
export {
  formatDate,
  formatDateTime,
  formatFileSize,
  formatMoney,
  formatNumber,
  formatPercent,
} from './format';
