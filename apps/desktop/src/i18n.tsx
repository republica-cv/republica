import { DEFAULT_LOCALE, HTML_LANG, type UiLocale } from '@republica/localization/locales';
import en from '@republica/localization/messages/en.json';
import ptPT from '@republica/localization/messages/pt-PT.json';
import { useEffect, type ReactNode } from 'react';
import { IntlProvider } from 'use-intl';

/**
 * Traduções (docs/localization.md): as mesmas mensagens ICU da web, com `use-intl`
 * (o núcleo do next-intl), para o comportamento ser idêntico em todas as plataformas.
 */
const MESSAGES: Record<UiLocale, typeof ptPT> = { 'pt-PT': ptPT, en };

/** Como na web: um sistema em inglês abre em inglês; qualquer outra língua, em português. */
export function detectLocale(languages: readonly string[] = navigator.languages): UiLocale {
  const first = (languages[0] ?? DEFAULT_LOCALE).toLowerCase();
  return first.startsWith('en') ? 'en' : DEFAULT_LOCALE;
}

export function I18nProvider({
  locale = detectLocale(),
  children,
}: {
  locale?: UiLocale;
  children: ReactNode;
}) {
  // Leitores de ecrã e hifenização no idioma certo.
  useEffect(() => {
    document.documentElement.lang = HTML_LANG[locale];
  }, [locale]);
  return (
    <IntlProvider locale={locale} messages={MESSAGES[locale]} timeZone="Atlantic/Cape_Verde">
      {children}
    </IntlProvider>
  );
}
