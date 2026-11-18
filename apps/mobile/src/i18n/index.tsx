import { DEFAULT_LOCALE, type UiLocale } from '@republica/localization/locales';
import en from '@republica/localization/messages/en.json';
import ptPT from '@republica/localization/messages/pt-PT.json';
import { getLocales } from 'expo-localization';
import type { ReactNode } from 'react';
import { IntlProvider } from 'use-intl';

/**
 * Traduções (docs/localization.md): as mesmas mensagens ICU da web, com `use-intl`
 * (o núcleo do next-intl), para o comportamento ser idêntico nas duas plataformas.
 */
const MESSAGES: Record<UiLocale, typeof ptPT> = { 'pt-PT': ptPT, en };

/** Como na web: um telemóvel em inglês abre em inglês; qualquer outra língua, em português. */
export function detectLocale(tags: readonly string[] = getLocales().map((l) => l.languageTag)) {
  const first = (tags[0] ?? DEFAULT_LOCALE).toLowerCase();
  return (first.startsWith('en') ? 'en' : DEFAULT_LOCALE) satisfies UiLocale;
}

export function I18nProvider({
  locale = detectLocale(),
  children,
}: {
  locale?: UiLocale;
  children: ReactNode;
}) {
  return (
    <IntlProvider locale={locale} messages={MESSAGES[locale]} timeZone="Atlantic/Cape_Verde">
      {children}
    </IntlProvider>
  );
}
