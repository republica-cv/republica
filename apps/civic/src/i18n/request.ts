import { DEFAULT_LOCALE, getMessages, type UiLocale } from '@republica/localization';
import { headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

/** Como no computador: um navegador em inglês abre em inglês; qualquer outro, em português. */
export function localeFrom(acceptLanguage: string | null): UiLocale {
  const first = (acceptLanguage ?? '').split(',')[0]?.trim().toLowerCase() ?? '';
  return first.startsWith('en') ? 'en' : DEFAULT_LOCALE;
}

/** Os textos vêm de @republica/localization, como no site: nenhum texto fixo no código. */
export default getRequestConfig(async () => {
  const locale = localeFrom((await headers()).get('accept-language'));
  return { locale, messages: getMessages(locale), timeZone: 'Atlantic/Cape_Verde' };
});
