'use server';

import { ApiClientError } from '@republica/api-client';
import { idSchema, pollCreateSchema, type PollUpdate } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';
import {
  apiErrorState,
  formValues,
  text,
  zodFieldErrors,
  type EditorState,
} from '@republica/management/form';
import {
  closesAtToInput,
  pollFieldErrors,
  pollFromForm,
  pollToFields,
} from '@republica/management/polls';

/**
 * Sondagens no painel (entrega 2.6b). Validação local com os mesmos esquemas Zod da API
 * (erros junto aos campos); a API volta a validar e decide permissões e estados (só
 * rascunhos se editam; publicar exige data de fecho válida). Tudo fica na auditoria (API).
 */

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

/** Publicada entretanto (CONFLICT `locked`): aviso geral; o resto como no editor. */
const apiFailure = (e: unknown): EditorState =>
  e instanceof ApiClientError && e.details.some((d) => d.path === 'poll')
    ? { error: 'conflict' }
    : apiErrorState(e);

export async function createPollAction(prev: EditorState, form: FormData): Promise<EditorState> {
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  let id: string;
  try {
    id = (await (await authedApi()).admin.polls.create(result.data)).id;
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`/sondagens/${id}?feito=created`);
}

/** Guardar um rascunho: só se envia o que mudou. */
export async function updatePollAction(prev: EditorState, form: FormData): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  const d = result.data;
  const api = (await authedApi()).admin.polls;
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
  redirect(`/sondagens/${id.data}?feito=saved`);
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

/** Motivo da recusa: o da sondagem (ex.: `too_soon`, `locked`) ou o código geral. */
function errorKey(e: unknown) {
  if (!(e instanceof ApiClientError)) return 'unavailable';
  return e.details[0]?.issue ?? CODES[e.code] ?? 'unavailable';
}

/** Publicar, fechar ou apagar: volta à página com o resultado no URL (sem JavaScript). */
export async function pollCommandAction(form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command');
  if (!id.success || !(COMMANDS as readonly string[]).includes(command)) {
    redirect('/sondagens?erro=unavailable');
  }
  const cmd = command as Command;
  const pollId = id.data ?? '';
  const api = (await authedApi()).admin.polls;
  let done = false;
  let error = 'unavailable';
  try {
    if (cmd === 'publish') await api.publish(pollId);
    else if (cmd === 'close') await api.close(pollId);
    else await api.remove(pollId);
    done = true;
  } catch (e) {
    error = errorKey(e);
  }
  if (done && cmd === 'delete') redirect(`/sondagens?feito=${DONE.delete}`);
  redirect(`/sondagens/${pollId}?${done ? `feito=${DONE[cmd]}` : `erro=${error}`}`);
}
