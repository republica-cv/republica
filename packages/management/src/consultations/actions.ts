import type { ApiClient } from '@republica/api-client';
import { consultationCreateSchema, idSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { formValues, text, zodFieldErrors, type EditorState } from '../form';
import { participationFailure } from '../polls/actions';
import { consultationFromForm, formFieldErrors } from './form';

/**
 * Gerir consultas (entregas 2.7b e 3B.7b), igual nos dois painéis: cada um passa a sua API
 * (`admin.consultations` ou `console.consultations(slug)`) e o caminho das consultas nele.
 * Validação local com os mesmos esquemas Zod da API (erros junto aos campos); a API volta a
 * validar e decide permissões e estados. Guardar envia o rascunho inteiro (o questionário
 * substitui o anterior). Tudo fica na auditoria.
 */

export type ConsultationsApi = ApiClient['admin']['consultations'];

const failed = (prev: EditorState, form: FormData, state: EditorState): EditorState => ({
  ...state,
  values: formValues(form),
  attempt: (prev.attempt ?? 0) + 1,
});

function parse(form: FormData) {
  const { data, rows } = consultationFromForm(form);
  const parsed = consultationCreateSchema.safeParse({
    ...data,
    description: data.description || undefined,
  });
  if (parsed.success) return { ok: true, data: parsed.data, rows } as const;
  return {
    ok: false,
    fields: formFieldErrors(zodFieldErrors(parsed.error, data), rows),
  } as const;
}

/** Erros da API: os dos campos vão para junto deles; publicada entretanto → conflito. */
function apiFailure(e: unknown, rows: number[]): EditorState {
  const state = participationFailure(e, 'consultation');
  return state.fields ? { ...state, fields: formFieldErrors(state.fields, rows) } : state;
}

export async function createConsultation(
  api: ConsultationsApi,
  base: string,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  let id: string;
  try {
    id = (await api.create(result.data)).id;
  } catch (e) {
    return failed(prev, form, apiFailure(e, result.rows));
  }
  redirect(`${base}/${id}?feito=created`);
}

export async function updateConsultation(
  api: ConsultationsApi,
  base: string,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  const { description, ...rest } = result.data;
  try {
    await api.update(id.data, {
      ...rest,
      description: description ?? '',
      proposalId: rest.proposalId ?? null,
      scopeRegion: rest.scopeRegion ?? null,
      scopeMunicipality: rest.scopeMunicipality ?? null,
      closesAt: rest.closesAt ?? null,
    });
  } catch (e) {
    return failed(prev, form, apiFailure(e, result.rows));
  }
  redirect(`${base}/${id.data}?feito=saved`);
}
