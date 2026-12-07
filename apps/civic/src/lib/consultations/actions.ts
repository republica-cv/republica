'use server';

import { ApiClientError } from '@republica/api-client';
import {
  consultationAnswersFromForm,
  encodeConsultationErrors,
  idSchema,
  isConsultationError,
} from '@republica/validation';
import { redirect } from 'next/navigation';
import { signInPath } from '../auth/paths';
import { authedApi } from '../auth/server';
import { consultationsPath } from './paths';

/**
 * Responder a uma consulta (entrega 2.12, como na web): funciona sem JavaScript. O
 * formulário envia as respostas e a página volta com o resultado no URL (erros por
 * pergunta incluídos). A API decide tudo; aqui só se lê o formulário.
 */
export async function answerConsultationAction(form: FormData) {
  const id = idSchema.safeParse(form.get('consultationId'));
  if (!id.success) redirect(consultationsPath({}));
  const consultationId = id.data;

  let outcome: Record<string, string>;
  try {
    await (
      await authedApi()
    ).me.consultations.answer(consultationId, consultationAnswersFromForm(form));
    outcome = { resposta: 'ok' };
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 401) {
      redirect(signInPath(consultationsPath({ id: consultationId })));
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
  redirect(consultationsPath({ id: consultationId, outcome }));
}
