'use server';

import { ApiClientError } from '@republica/api-client';
import {
  consultationAnswersFromForm,
  encodeConsultationErrors,
  idSchema,
  isConsultationError,
} from '@republica/validation';
import { hasLocale } from 'next-intl';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { signInPath } from '../auth/paths';
import { authedApi } from '../auth/server';
import { consultationsPath } from './present';

/**
 * Responder a uma consulta na web (entrega 2.7b). Funciona sem JavaScript: o formulário
 * envia as respostas e a página volta com o resultado no URL (erros por pergunta
 * incluídos). A API decide tudo; aqui só se lê o formulário.
 */
export async function answerConsultationAction(form: FormData) {
  const value = form.get('locale');
  const locale =
    typeof value === 'string' && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
  const id = idSchema.safeParse(form.get('consultationId'));
  if (!id.success) redirect({ href: consultationsPath({}), locale });
  const consultationId = id.data ?? '';
  const back = (outcome: Record<string, string>) =>
    consultationsPath({ id: consultationId, outcome });

  let outcome: Record<string, string>;
  try {
    await (
      await authedApi(locale)
    ).me.consultations.answer(consultationId, consultationAnswersFromForm(form));
    outcome = { resposta: 'ok' };
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 401) {
      redirect({ href: signInPath(consultationsPath({ id: consultationId })), locale });
    }
    if (e instanceof ApiClientError && e.code === 'VALIDATION_ERROR') {
      const questions = encodeConsultationErrors(e.details);
      outcome = questions ? { erro: 'form', perguntas: questions } : { erro: 'invalid' };
    } else {
      const issue =
        e instanceof ApiClientError
          ? e.details.find((d) => d.path === 'consultation')?.issue
          : undefined;
      outcome = { erro: isConsultationError(issue) ? issue : 'unavailable' };
    }
  }
  redirect({ href: back(outcome), locale });
}
