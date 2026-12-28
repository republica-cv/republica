'use server';

import { ApiClientError } from '@republica/api-client';
import { idSchema, opportunityCreateSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';
import {
  apiErrorState,
  formValues,
  text,
  zodFieldErrors,
  type EditorState,
} from '@republica/management/form';

/**
 * Oportunidades de voluntariado no painel (entrega 2.10b). Validação local com os mesmos
 * esquemas Zod da API; a API volta a validar e decide permissões e território (fora dele:
 * `out_of_scope`). Tudo fica na auditoria (API).
 */

const failed = (prev: EditorState, form: FormData, state: EditorState): EditorState => ({
  ...state,
  values: {
    ...formValues(form),
    areas: form.getAll('areas').join(','),
    availability: form.getAll('availability').join(','),
  },
  attempt: (prev.attempt ?? 0) + 1,
});

/** "fotografia, inglês" → ["fotografia", "inglês"]. */
const list = (value: string) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

function opportunityFromForm(form: FormData) {
  const spots = text(form, 'spots');
  return {
    title: text(form, 'title'),
    description: text(form, 'description'),
    areas: form.getAll('areas').filter((v): v is string => typeof v === 'string'),
    skills: list(text(form, 'skills')),
    availability: form.getAll('availability').filter((v): v is string => typeof v === 'string'),
    remote: form.get('remote') === 'on',
    municipality: text(form, 'municipality') || null,
    spots: spots === '' ? null : Number(spots),
    startsOn: text(form, 'startsOn') || null,
    endsOn: text(form, 'endsOn') || null,
  };
}

function parse(form: FormData) {
  const data = opportunityFromForm(form);
  const parsed = opportunityCreateSchema.safeParse(data);
  if (!parsed.success) {
    const fields = zodFieldErrors(parsed.error, data);
    // As listas (áreas, competências) mostram o erro junto ao grupo.
    for (const key of Object.keys(fields)) {
      const root = key.split('.')[0] ?? key;
      if (root !== key) fields[root] ??= fields[key] ?? 'invalid';
    }
    if (fields.areas) fields.areas = 'volunteerAreas';
    if (fields.skills) fields.skills = 'volunteerSkills';
    if (fields.endsOn) fields.endsOn = 'endsAfterStart';
    return { ok: false, fields } as const;
  }
  return { ok: true, data: parsed.data } as const;
}

function apiFailure(e: unknown): EditorState {
  if (e instanceof ApiClientError && e.details.some((d) => d.issue === 'out_of_scope')) {
    return { error: 'form', fields: { municipality: 'outOfScope' } };
  }
  return apiErrorState(e);
}

export async function createOpportunityAction(
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  let id: string;
  try {
    id = (await (await authedApi()).admin.volunteering.create(result.data)).id;
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`/voluntariado/${id}?feito=created`);
}

/** Guardar: envia-se o formulário inteiro (o histórico fica na auditoria). */
export async function updateOpportunityAction(
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  try {
    await (
      await authedApi()
    ).admin.volunteering.update(id.data, {
      ...result.data,
      municipality: result.data.municipality ?? null,
      spots: result.data.spots ?? null,
      startsOn: result.data.startsOn ?? null,
      endsOn: result.data.endsOn ?? null,
    });
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`/voluntariado/${id.data}?feito=saved`);
}

const CODES: Partial<Record<string, string>> = {
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
  NOT_FOUND: 'notFound',
};
const errorKey = (e: unknown) =>
  e instanceof ApiClientError
    ? (e.details[0]?.issue ?? CODES[e.code] ?? 'unavailable')
    : 'unavailable';

type Command = 'open' | 'close' | 'delete' | 'notify' | 'accept' | 'decline';
const COMMANDS: readonly Command[] = ['open', 'close', 'delete', 'notify', 'accept', 'decline'];

/** Abrir, fechar, apagar, avisar os compatíveis, aceitar ou recusar: volta com o resultado. */
export async function opportunityCommandAction(form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command') as Command;
  if (!id.success || !COMMANDS.includes(command)) redirect('/voluntariado?erro=unavailable');
  const opportunityId = id.data ?? '';
  const api = (await authedApi()).admin.volunteering;
  let outcome = '';
  let deleted = false;
  try {
    if (command === 'open') {
      await api.open(opportunityId);
      outcome = 'feito=opened';
    } else if (command === 'close') {
      await api.close(opportunityId);
      outcome = 'feito=closed';
    } else if (command === 'delete') {
      await api.remove(opportunityId);
      deleted = true;
    } else if (command === 'notify') {
      const { notified } = await api.notifyMatches(opportunityId);
      outcome = `feito=notified&avisados=${notified}`;
    } else {
      const application = idSchema.safeParse(text(form, 'applicationId'));
      if (!application.success) throw new Error('candidatura');
      await api.decide(application.data, command);
      outcome = `feito=${command === 'accept' ? 'accepted' : 'declined'}&candidaturas=1`;
    }
  } catch (e) {
    outcome = `erro=${errorKey(e)}`;
  }
  if (deleted) redirect('/voluntariado?feito=deleted');
  redirect(`/voluntariado/${opportunityId}?${outcome}`);
}
