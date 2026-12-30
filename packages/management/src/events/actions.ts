import { ApiClientError, type ApiClient } from '@republica/api-client';
import {
  eventCancelSchema,
  eventCreateSchema,
  idSchema,
  type EventUpdate,
} from '@republica/validation';
import { redirect } from 'next/navigation';
import { apiErrorState, formValues, text, zodFieldErrors, type EditorState } from '../form';
import { eventFieldErrors, eventFromForm, eventToFields } from './form';

/**
 * Gerir eventos (entregas 2.9b e 3B.8b), igual nos dois painéis: cada um passa a sua API
 * (`admin.events` ou `console.events(slug)`) e o caminho dos eventos nele (`base`); as Server
 * Actions de cada app só chamam estas funções. Validação local com os mesmos esquemas Zod da
 * API (erros junto aos campos); a API volta a validar e decide permissões e estados
 * (cancelado não se edita; só rascunhos se apagam). Tudo fica na auditoria (API).
 */

export type EventsApi = ApiClient['admin']['events'];

const failed = (prev: EditorState, form: FormData, state: EditorState): EditorState => ({
  ...state,
  values: formValues(form),
  attempt: (prev.attempt ?? 0) + 1,
});

/** Valida o formulário; devolve os dados ou os erros por campo. */
function parse(form: FormData) {
  const data = eventFromForm(form);
  const parsed = eventCreateSchema.safeParse({
    ...data,
    summary: data.summary || undefined,
    description: data.description || undefined,
    venue: data.venue || undefined,
    address: data.address || undefined,
  });
  if (!parsed.success) {
    return { ok: false, fields: eventFieldErrors(zodFieldErrors(parsed.error, data)) } as const;
  }
  return { ok: true, data: parsed.data } as const;
}

/**
 * Erro da API: organização suspensa ou arquivada (só leitura), regras do evento com texto
 * próprio; o resto como no editor.
 */
function apiFailure(e: unknown): EditorState {
  if (e instanceof ApiClientError) {
    if (e.details.some((d) => d.path === 'organization')) return { error: 'readOnly' };
    if (e.details.some((d) => d.path === 'event')) return { error: 'conflict' };
    const fields: Record<string, string> = {};
    for (const d of e.details) fields[d.path.replace(/^body\./, '')] = d.issue;
    const specific = eventFieldErrors(fields);
    if (Object.entries(specific).some(([key, value]) => value !== fields[key])) {
      return { error: 'form', fields: specific };
    }
  }
  return apiErrorState(e);
}

export async function createEvent(
  api: EventsApi,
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

/** Guardar: só se envia o que mudou (num evento publicado, mudar a hora ou o local avisa). */
export async function updateEvent(
  api: EventsApi,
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
    const current = await api.get(id.data);
    const saved = eventToFields(current);
    const sent = eventToFields({
      ...current,
      title: d.title,
      summary: d.summary ?? null,
      description: d.description ?? null,
      format: d.format,
      timeZone: d.timeZone,
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      venue: d.venue ?? null,
      address: d.address ?? null,
      municipality: d.municipality ? { slug: d.municipality, name: '' } : null,
      streamUrl: d.streamUrl ?? null,
      capacity: d.capacity ?? null,
      audience: d.audience,
      visibility: d.visibility,
      registrationClosesAt: d.registrationClosesAt ?? null,
    });
    const changed = (key: string) => sent[key] !== saved[key];
    const body: EventUpdate = {
      ...(changed('title') && { title: d.title }),
      ...(changed('summary') && { summary: d.summary ?? '' }),
      ...(changed('description') && { description: d.description ?? '' }),
      ...(changed('format') && { format: d.format }),
      ...(changed('timeZone') && { timeZone: d.timeZone }),
      // Mudar o fuso muda as horas em UTC: vão juntas.
      ...((changed('startsAt') || changed('timeZone')) && { startsAt: d.startsAt }),
      ...((changed('endsAt') || changed('timeZone')) && { endsAt: d.endsAt }),
      ...(changed('venue') && { venue: d.venue ?? '' }),
      ...(changed('address') && { address: d.address ?? '' }),
      ...(changed('municipality') && { municipality: d.municipality ?? null }),
      ...(changed('streamUrl') && { streamUrl: d.streamUrl ?? null }),
      ...(changed('capacity') && { capacity: d.capacity ?? null }),
      ...(changed('audience') && { audience: d.audience }),
      ...(changed('visibility') && { visibility: d.visibility }),
      ...((changed('registrationClosesAt') || changed('timeZone')) && {
        registrationClosesAt: d.registrationClosesAt ?? null,
      }),
    };
    if (Object.keys(body).length === 0) return failed(prev, form, { error: 'noChanges' });
    await api.update(id.data, body);
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${base}/${id.data}?feito=saved`);
}

const CODES: Partial<Record<string, string>> = {
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
  NOT_FOUND: 'notFound',
};

/** Motivo da recusa: só leitura, o do evento (ex.: `past`, `locked`) ou o código geral. */
function errorKey(e: unknown) {
  if (!(e instanceof ApiClientError)) return 'unavailable';
  if (e.details.some((d) => d.path === 'organization')) return 'readOnly';
  return e.details[0]?.issue ?? CODES[e.code] ?? 'unavailable';
}

/** Publicar, cancelar (com motivo) ou apagar: volta à página com o resultado no URL. */
export async function runEventCommand(api: EventsApi, base: string, form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command');
  if (!id.success || !['publish', 'cancel', 'delete'].includes(command)) {
    redirect(`${base}?erro=unavailable`);
  }
  const eventId = id.data ?? '';
  let error: string | null = null;
  try {
    if (command === 'publish') await api.publish(eventId);
    else if (command === 'delete') await api.remove(eventId);
    else {
      const reason = eventCancelSchema.safeParse({ reason: text(form, 'reason') });
      if (!reason.success) error = 'reasonRequired';
      else await api.cancel(eventId, reason.data);
    }
  } catch (e) {
    error = errorKey(e);
  }
  if (!error && command === 'delete') redirect(`${base}?feito=deleted`);
  const done = command === 'publish' ? 'published' : 'cancelled';
  redirect(`${base}/${eventId}?${error ? `erro=${error}` : `feito=${done}`}`);
}
