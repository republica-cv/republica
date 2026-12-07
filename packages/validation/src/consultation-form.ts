import type { ConsultationAnswer } from './consultations';

/**
 * Formulário de uma consulta sem JavaScript (web e apps/civic, entregas 2.7b e 2.12):
 * campos → respostas da API e o resultado no URL (erros por pergunta). Sem React nem
 * caminhos: cada app monta os seus.
 */

/** Motivos de recusa (gerais ou de uma pergunta) que as páginas sabem explicar. */
export const CONSULTATION_ERRORS = [
  'already_answered',
  'closed',
  'members_only',
  'out_of_scope',
  'required',
  'too_many',
  'invalid',
  'form',
  'unavailable',
] as const;
export type ConsultationError = (typeof CONSULTATION_ERRORS)[number];

export const isConsultationError = (value: string | undefined): value is ConsultationError =>
  (CONSULTATION_ERRORS as readonly string[]).includes(value ?? '');

/** O que se usa de um FormData (o pacote não depende dos tipos do navegador). */
export interface FormFields {
  entries(): Iterable<[string, unknown]>;
}

/**
 * Campos do formulário → respostas da API. Cada pergunta usa o seu prefixo: `o:` opções
 * escolhidas, `v:` valor da escala, `t:` comentário (vazio = sem resposta).
 */
export function consultationAnswersFromForm(form: FormFields): ConsultationAnswer['answers'] {
  const byQuestion = new Map<string, ConsultationAnswer['answers'][number]>();
  for (const [key, raw] of form.entries()) {
    if (typeof raw !== 'string') continue;
    const value = raw.trim();
    const match = /^([ovt]):([0-9a-f-]{36})$/.exec(key);
    if (!match || value === '') continue;
    const [, kind, questionId = ''] = match;
    const current = byQuestion.get(questionId);
    if (kind === 'o') {
      byQuestion.set(questionId, {
        questionId,
        optionIds: [...(current?.optionIds ?? []), value],
      });
    } else if (kind === 'v') {
      byQuestion.set(questionId, { questionId, value: Number(value) });
    } else {
      byQuestion.set(questionId, { questionId, text: value });
    }
  }
  return [...byQuestion.values()];
}

/** Erros por pergunta no URL: `perguntas=<id>:<motivo>,…` (só ids e motivos conhecidos). */
export function encodeConsultationErrors(details: { path: string; issue: string }[]): string {
  return details
    .map((d) => {
      const id = /^body\.answers\.([0-9a-f-]{36})$/.exec(d.path)?.[1];
      return id && isConsultationError(d.issue) ? `${id}:${d.issue}` : null;
    })
    .filter(Boolean)
    .join(',');
}

export interface ConsultationOutcome {
  answered: boolean;
  error: ConsultationError | null;
  /** Pergunta → motivo. */
  questions: Record<string, ConsultationError>;
}

/** O resultado no URL (`resposta=ok`, `erro=…`, `perguntas=…`) → o que a página mostra. */
export function consultationOutcomeFrom(
  query: Record<string, string | string[] | undefined>,
): ConsultationOutcome {
  const first = (key: string) => {
    const value = query[key];
    return (Array.isArray(value) ? value[0] : value) || undefined;
  };
  const error = first('erro');
  const questions: Record<string, ConsultationError> = {};
  for (const pair of (first('perguntas') ?? '').split(',').slice(0, 20)) {
    const [id, issue] = pair.split(':');
    if (id && /^[0-9a-f-]{36}$/.test(id) && isConsultationError(issue)) questions[id] = issue;
  }
  return {
    answered: first('resposta') === 'ok',
    error: isConsultationError(error) ? error : null,
    questions,
  };
}
