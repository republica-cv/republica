import type { AdminConsultation, ConsultationQuestionKind } from '@republica/validation';
import { text } from '../form';
import { closesAtFromInput, closesAtToInput, optionsFromText } from '../polls/form';

/**
 * Formulário das consultas (entrega 2.7b): FormData → dados da API. O questionário usa um
 * número fixo de blocos (funciona sem JavaScript); um bloco com a pergunta vazia não conta.
 * Data de fecho na hora de Cabo Verde, como nas sondagens.
 */

export const QUESTION_ROWS = 8;
const KINDS: readonly ConsultationQuestionKind[] = [
  'single_choice',
  'multiple_choice',
  'scale',
  'text',
];

export function consultationFromForm(form: FormData) {
  const scope = text(form, 'scope') || 'national';
  /** Bloco do formulário de cada pergunta enviada (para pôr os erros no sítio certo). */
  const rows: number[] = [];
  const questions = [];
  for (let i = 0; i < QUESTION_ROWS; i++) {
    const prompt = text(form, `q.${i}.prompt`);
    if (!prompt) continue;
    const kindValue = text(form, `q.${i}.kind`) as ConsultationQuestionKind;
    const kind = KINDS.includes(kindValue) ? kindValue : 'single_choice';
    const choice = kind === 'single_choice' || kind === 'multiple_choice';
    const maxChoices = Number(text(form, `q.${i}.maxChoices`) || 1);
    rows.push(i);
    questions.push({
      kind,
      prompt,
      required: form.get(`q.${i}.required`) === 'on',
      maxChoices: kind === 'multiple_choice' ? maxChoices : 1,
      options: choice ? optionsFromText(text(form, `q.${i}.options`)) : [],
      ...(kind === 'scale' && {
        scaleMinLabel: text(form, `q.${i}.scaleMinLabel`),
        scaleMaxLabel: text(form, `q.${i}.scaleMaxLabel`),
      }),
    });
  }
  return {
    data: {
      title: text(form, 'title'),
      description: text(form, 'description'),
      proposalId: text(form, 'proposalId') || null,
      // As da plataforma não mostram estes campos: para qualquer conta e públicas.
      audience: text(form, 'audience') || 'everyone',
      visibility: text(form, 'visibility') || 'public',
      scope,
      scopeRegion: scope === 'island' ? text(form, 'scopeRegion') || null : null,
      scopeMunicipality: scope === 'municipality' ? text(form, 'scopeMunicipality') || null : null,
      resultsVisibility: text(form, 'resultsVisibility') || 'after_close',
      closesAt: closesAtFromInput(text(form, 'closesAt')),
      questions,
    },
    rows,
  };
}

/** Erros dos campos (caminhos da API) → nomes dos campos do formulário. */
export function formFieldErrors(fields: Record<string, string>, rows: number[]) {
  const out: Record<string, string> = {};
  for (const [path, key] of Object.entries(fields)) {
    const q = /^questions\.(\d+)\.(\w+)/.exec(path);
    if (q) {
      const row = rows[Number(q[1])];
      // Mensagens próprias para as opções e o máximo de escolhas.
      const message =
        q[2] === 'options' ? 'consultationOptions' : q[2] === 'maxChoices' ? 'tooManyChoices' : key;
      if (row !== undefined) out[`q.${row}.${q[2]}`] ??= message;
    } else if (path === 'questions') {
      out['q.0.prompt'] ??= 'noQuestions';
    } else {
      out[path] ??= key;
    }
  }
  return out;
}

/** Valores do formulário a partir da consulta guardada. */
export function consultationToFields(c: AdminConsultation | null): Record<string, string> {
  const fields: Record<string, string> = {
    title: c?.title ?? '',
    description: c?.description ?? '',
    proposalId: c?.proposal?.id ?? '',
    audience: c?.audience ?? 'everyone',
    visibility: c?.visibility ?? 'public',
    scope: c?.scope ?? 'national',
    scopeRegion: c?.scope === 'island' ? (c.territory?.slug ?? '') : '',
    scopeMunicipality: c?.scope === 'municipality' ? (c.territory?.slug ?? '') : '',
    resultsVisibility: c?.resultsVisibility ?? 'after_close',
    closesAt: closesAtToInput(c?.closesAt ?? null),
  };
  for (let i = 0; i < QUESTION_ROWS; i++) {
    const q = c?.questions[i];
    fields[`q.${i}.kind`] = q?.kind ?? 'single_choice';
    fields[`q.${i}.prompt`] = q?.prompt ?? '';
    fields[`q.${i}.required`] = q ? String(q.required) : 'true';
    fields[`q.${i}.options`] = q?.options.map((o) => o.label).join('\n') ?? '';
    fields[`q.${i}.maxChoices`] = String(q?.maxChoices ?? 1);
    fields[`q.${i}.scaleMinLabel`] = q?.scaleMinLabel ?? '';
    fields[`q.${i}.scaleMaxLabel`] = q?.scaleMaxLabel ?? '';
  }
  return fields;
}
