'use server';

import { ApiClientError } from '@republica/api-client';
import { consultationCreateSchema, idSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';
import {
  apiErrorState,
  formValues,
  text,
  zodFieldErrors,
  type EditorState,
} from '@republica/management/form';
import { consultationFromForm, formFieldErrors } from '@republica/management/consultations';

/**
 * Consultas no painel (entrega 2.7b). Validação local com os mesmos esquemas Zod da API
 * (erros junto aos campos); a API volta a validar e decide permissões e estados. Guardar
 * envia o rascunho inteiro (o questionário substitui o anterior). Tudo fica na auditoria.
 */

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
  if (e instanceof ApiClientError && e.details.some((d) => d.path === 'consultation')) {
    return { error: 'conflict' };
  }
  const state = apiErrorState(e);
  return state.fields ? { ...state, fields: formFieldErrors(state.fields, rows) } : state;
}

export async function createConsultationAction(
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  let id: string;
  try {
    id = (await (await authedApi()).admin.consultations.create(result.data)).id;
  } catch (e) {
    return failed(prev, form, apiFailure(e, result.rows));
  }
  redirect(`/consultas/${id}?feito=created`);
}

export async function updateConsultationAction(
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  const { description, ...rest } = result.data;
  try {
    await (
      await authedApi()
    ).admin.consultations.update(id.data, {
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
  redirect(`/consultas/${id.data}?feito=saved`);
}

const COMMANDS = ['publish', 'close', 'delete'] as const;
type Command = (typeof COMMANDS)[number];
const DONE: Record<Command, string> = { publish: 'published', close: 'closed', delete: 'deleted' };
const CODES: Partial<Record<string, string>> = {
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
  NOT_FOUND: 'notFound',
};

/** Publicar, fechar ou apagar: volta à página com o resultado no URL (sem JavaScript). */
export async function consultationCommandAction(form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command');
  if (!id.success || !(COMMANDS as readonly string[]).includes(command)) {
    redirect('/consultas?erro=unavailable');
  }
  const cmd = command as Command;
  const consultationId = id.data ?? '';
  const api = (await authedApi()).admin.consultations;
  let done = false;
  let error = 'unavailable';
  try {
    if (cmd === 'publish') await api.publish(consultationId);
    else if (cmd === 'close') await api.close(consultationId);
    else await api.remove(consultationId);
    done = true;
  } catch (e) {
    error = e instanceof ApiClientError ? (e.details[0]?.issue ?? CODES[e.code] ?? error) : error;
  }
  if (done && cmd === 'delete') redirect(`/consultas?feito=${DONE.delete}`);
  redirect(`/consultas/${consultationId}?${done ? `feito=${DONE[cmd]}` : `erro=${error}`}`);
}
