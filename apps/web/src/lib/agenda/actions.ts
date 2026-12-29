'use server';

import { ApiClientError } from '@republica/api-client';
import { idSchema, slugSchema } from '@republica/validation';
import { hasLocale } from 'next-intl';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { signInPath } from '../auth/paths';
import { authedApi } from '../auth/server';
import { eventPath } from './paths';
import { sectionPath } from '@republica/deep-links';

/**
 * Inscrição num evento na web (entrega 2.9b). Funciona sem JavaScript: o formulário envia
 * e a página volta com o resultado no URL. A API decide tudo (sessão, público, lugares).
 */

const ISSUES = ['full', 'closed', 'ended', 'cancelled', 'members_only'] as const;

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
};

export async function registrationAction(form: FormData) {
  const value = text(form, 'locale');
  const locale = hasLocale(routing.locales, value) ? value : routing.defaultLocale;
  const id = idSchema.safeParse(text(form, 'eventId'));
  const slug = slugSchema.safeParse(text(form, 'slug'));
  if (!id.success || !slug.success) return redirect({ href: sectionPath('agenda'), locale });
  const register = text(form, 'op') !== 'unregister';
  let outcome: Record<string, string>;
  try {
    const api = (await authedApi(locale)).me.events;
    await (register ? api.register(id.data) : api.unregister(id.data));
    outcome = { inscricao: register ? 'ok' : 'cancelada' };
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 401) {
      redirect({ href: signInPath(eventPath(slug.data)), locale });
    }
    const issue = e instanceof ApiClientError ? e.details[0]?.issue : undefined;
    outcome = {
      erro: (ISSUES as readonly string[]).includes(issue ?? '') ? (issue ?? '') : 'unavailable',
    };
  }
  return redirect({ href: `${eventPath(slug.data, outcome)}#inscricao`, locale });
}
