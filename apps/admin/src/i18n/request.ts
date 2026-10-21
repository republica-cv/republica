import { DEFAULT_LOCALE, getMessages } from '@republica/localization';
import { getRequestConfig } from 'next-intl/server';

/**
 * O painel é, por agora, só em português (a equipa editorial trabalha em PT).
 * Os textos vêm de @republica/localization, como no site: nenhum texto fixo no código.
 */
export default getRequestConfig(async () => ({
  locale: DEFAULT_LOCALE,
  messages: getMessages(DEFAULT_LOCALE),
  timeZone: 'Atlantic/Cape_Verde',
}));
