import { getMessages, isMachineLocale } from '@republica/localization';
import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { getMachineMessages } from './machine';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const messages = isMachineLocale(locale)
    ? (await getMachineMessages(locale)).messages
    : getMessages(locale);
  return { locale, messages, timeZone: 'Atlantic/Cape_Verde' };
});
