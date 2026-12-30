import { ApiClientError, type ApiClient } from '@republica/api-client';
import { idSchema, pollCreateSchema, type PollUpdate } from '@republica/validation';
import { redirect } from 'next/navigation';
import { apiErrorState, formValues, text, zodFieldErrors, type EditorState } from '../form';
import { closesAtToInput, pollFieldErrors, pollFromForm, pollToFields } from './form';

/**
 * Gerir sondagens (entregas 2.6b e 3B.7b), igual nos dois painéis: o da plataforma e o de
 * cada organização. Cada painel passa a sua API (`admin.polls` ou `console.polls(slug)`) e o
 * caminho das sondagens nele (`base`); as Server Actions de cada app só chamam estas funções.
 * Validação local com os mesmos esquemas Zod da API (erros junto aos campos); a API volta a
 * validar e decide permissões e estados (só rascunhos se editam; publicar exige data de
 * fecho válida). Tudo fica na auditoria (API).
 */

export type PollsApi = ApiClient['admin']['polls'];

const failed = (prev: EditorState, form: FormData, state: EditorState): EditorState => ({
  ...state,
  values: formValues(form),
  attempt: (prev.attempt ?? 0) + 1,
});

/** Valida o formulário; devolve os dados ou os erros por campo. */
function parse(form: FormData) {
  const data = pollFromForm(form);
  const parsed = pollCreateSchema.safeParse({
    ...data,
    description: data.description || undefined,
  });
  const fields = pollFieldErrors(data, parsed.success ? {} : zodFieldErrors(parsed.error, data));
  if (!parsed.success || Object.keys(fields).length > 0) return { ok: false, fields } as const;
  return { ok: true, data: parsed.data } as const;
}

/**
 * Publicada entretanto (CONFLICT `locked`): aviso geral; organização suspensa ou arquivada:
 * o painel só lê; o resto como no editor.
 */
export function participationFailure(e: unknown, entity: 'poll' | 'consultation'): EditorState {
  if (e instanceof ApiClientError && e.details.some((d) => d.path === 'organization')) {
    return { error: 'readOnly' };
  }
  if (e instanceof ApiClientError && e.details.some((d) => d.path === entity)) {
    return { error: 'conflict' };
  }
  return apiErrorState(e);
}
const apiFailure = (e: unknown) => participationFailure(e, 'poll');

export async function createPoll(
  api: PollsApi,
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
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${base}/${id}?feito=created`);
}

/** Guardar um rascunho: só se envia o que mudou. */
export async function updatePoll(
  api: PollsApi,
  base: string,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  const d = result.data;
  try {
    const saved = pollToFields(await api.get(id.data));
    const sent: Record<keyof PollUpdate, string> = {
      question: d.question,
      description: d.description ?? '',
      options: d.options.join('\n'),
      maxChoices: String(d.maxChoices),
      audience: d.audience,
      visibility: d.visibility,
      resultsVisibility: d.resultsVisibility,
      closesAt: closesAtToInput(d.closesAt ?? null),
    };
    const changed = (key: keyof PollUpdate) => sent[key] !== saved[key];
    const body: PollUpdate = {
      ...(changed('question') && { question: d.question }),
      ...(changed('description') && { description: d.description ?? '' }),
      ...(changed('options') && { options: d.options }),
      ...(changed('maxChoices') && { maxChoices: d.maxChoices }),
      ...(changed('audience') && { audience: d.audience }),
      ...(changed('visibility') && { visibility: d.visibility }),
      ...(changed('resultsVisibility') && { resultsVisibility: d.resultsVisibility }),
      ...(changed('closesAt') && { closesAt: d.closesAt ?? null }),
    };
    if (Object.keys(body).length === 0) return failed(prev, form, { error: 'noChanges' });
    await api.update(id.data, body);
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${base}/${id.data}?feito=saved`);
}

export const COMMANDS = ['publish', 'close', 'delete'] as const;
type Command = (typeof COMMANDS)[number];
const DONE: Record<Command, string> = { publish: 'published', close: 'closed', delete: 'deleted' };
const CODES: Partial<Record<string, string>> = {
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
  NOT_FOUND: 'notFound',
};

/** Motivo da recusa: o da sondagem ou consulta (ex.: `too_soon`, `locked`) ou o código geral. */
export function commandErrorKey(e: unknown) {
  if (!(e instanceof ApiClientError)) return 'unavailable';
  // Organização suspensa ou arquivada: o painel só lê.
  if (e.details.some((d) => d.path === 'organization')) return 'readOnly';
  return e.details[0]?.issue ?? CODES[e.code] ?? 'unavailable';
}

/**
 * Publicar, fechar ou apagar uma sondagem ou consulta: volta à página com o resultado no URL
 * (funciona sem JavaScript).
 */
export async function runCommand(
  api: {
    publish(id: string): Promise<unknown>;
    close(id: string): Promise<unknown>;
    remove(id: string): Promise<unknown>;
  },
  base: string,
  form: FormData,
): Promise<never> {
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command');
  if (!id.success || !(COMMANDS as readonly string[]).includes(command)) {
    redirect(`${base}?erro=unavailable`);
  }
  const cmd = command as Command;
  const itemId = id.data ?? '';
  let done = false;
  let error = 'unavailable';
  try {
    if (cmd === 'publish') await api.publish(itemId);
    else if (cmd === 'close') await api.close(itemId);
    else await api.remove(itemId);
    done = true;
  } catch (e) {
    error = commandErrorKey(e);
  }
  if (done && cmd === 'delete') redirect(`${base}?feito=${DONE.delete}`);
  redirect(`${base}/${itemId}?${done ? `feito=${DONE[cmd]}` : `erro=${error}`}`);
}
