'use server';

import { ApiClientError } from '@republica/api-client';
import { idSchema, slugSchema } from '@republica/validation';
import { hasLocale } from 'next-intl';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { signInPath } from '../auth/paths';
import { authedApi } from '../auth/server';
import { isPollError, pollsPath } from './present';

/**
 * Responder a uma sondagem na web (entrega 2.6b). Funciona sem JavaScript: o formulário
 * envia as opções e a página volta com o resultado no URL. A API decide tudo (uma vez por
 * pessoa, aberta, só membros); aqui só se lê o formulário.
 */

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
};

export async function answerPollAction(form: FormData) {
  const value = text(form, 'locale');
  const locale = hasLocale(routing.locales, value) ? value : routing.defaultLocale;
  const id = idSchema.safeParse(text(form, 'pollId'));
  if (!id.success) redirect({ href: pollsPath({}), locale });
  const pollId = id.data ?? '';
  // Volta à página de onde veio: a sondagem, ou a lista (da Ágora ou de uma organização).
  const organization = slugSchema.safeParse(text(form, 'organization')).data;
  const page = text(form, 'detail') === '1' ? { id: pollId } : { organization };
  const back = (outcome: Record<string, string>) =>
    pollsPath({ ...page, outcome: { sondagem: pollId, ...outcome } });

  const optionIds = form.getAll('option').filter((v): v is string => typeof v === 'string');
  if (optionIds.length === 0) redirect({ href: back({ erro: 'invalid' }), locale });

  let outcome: Record<string, string>;
  try {
    await (await authedApi(locale)).me.polls.answer(pollId, optionIds);
    outcome = { resposta: 'ok' };
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 401) {
      redirect({ href: signInPath(pollsPath(page)), locale });
    }
    const issue =
      e instanceof ApiClientError
        ? e.details.find((d) => d.path === 'poll' || d.path === 'body.optionIds')?.issue
        : undefined;
    outcome = { erro: isPollError(issue) ? issue : 'unavailable' };
  }
  redirect({ href: back(outcome), locale });
}
