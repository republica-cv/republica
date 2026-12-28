'use server';

import { ApiClientError } from '@republica/api-client';
import {
  idSchema,
  indicatorCreateSchema,
  indicatorFrequencySchema,
  parseIndicatorValues,
  type IndicatorUpdate,
} from '@republica/validation';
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
 * Observatório no painel (entrega 3.1c). Validação local com os mesmos esquemas Zod da API
 * (erros junto aos campos); a API volta a validar e decide permissões e estados. Tudo fica
 * na auditoria (API).
 */

export interface ValuesState extends EditorState {
  /** Linhas com problemas (o texto fica como a pessoa o escreveu). */
  lines?: { line: number; issue: string }[] | undefined;
}

const failed = <S extends EditorState>(prev: S, form: FormData, state: S): S => ({
  ...state,
  values: formValues(form),
  attempt: (prev.attempt ?? 0) + 1,
});

function fromForm(form: FormData) {
  const decimals = text(form, 'decimals');
  return {
    theme: text(form, 'theme'),
    title: text(form, 'title'),
    description: text(form, 'description'),
    unit: text(form, 'unit'),
    decimals: decimals === '' ? 1 : Number(decimals),
    frequency: text(form, 'frequency') || 'year',
    sourceName: text(form, 'sourceName'),
    sourceUrl: text(form, 'sourceUrl'),
    methodology: text(form, 'methodology'),
  };
}

function parse(form: FormData) {
  const data = fromForm(form);
  const parsed = indicatorCreateSchema.safeParse({
    ...data,
    description: data.description || undefined,
  });
  if (!parsed.success) return { ok: false, fields: zodFieldErrors(parsed.error, data) } as const;
  return { ok: true, data: parsed.data } as const;
}

/** Regras do indicador (ex.: `has_values`) com texto próprio; o resto como no editor. */
function apiFailure(e: unknown): EditorState {
  if (e instanceof ApiClientError) {
    const issue = e.details.find((d) => d.path === 'indicator')?.issue;
    if (issue) return { error: issue };
  }
  return apiErrorState(e);
}

export async function createIndicatorAction(
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  let id: string;
  try {
    id = (await (await authedApi()).admin.indicators.create(result.data)).id;
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`/dados/${id}?feito=created`);
}

/** Guardar: só se envia o que mudou (a frequência só muda sem valores). */
export async function updateIndicatorAction(
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  const d = result.data;
  const api = (await authedApi()).admin.indicators;
  try {
    const current = await api.get(id.data);
    const body: IndicatorUpdate = {
      ...(d.theme !== current.theme && { theme: d.theme }),
      ...(d.title !== current.title && { title: d.title }),
      ...((d.description ?? '') !== (current.description ?? '') && {
        description: d.description ?? '',
      }),
      ...(d.unit !== current.unit && { unit: d.unit }),
      ...(d.decimals !== current.decimals && { decimals: d.decimals }),
      ...(d.frequency !== current.frequency && { frequency: d.frequency }),
      ...(d.sourceName !== current.source.name && { sourceName: d.sourceName }),
      ...(d.sourceUrl !== current.source.url && { sourceUrl: d.sourceUrl }),
      ...(d.methodology !== current.methodology && { methodology: d.methodology }),
    };
    if (Object.keys(body).length === 0) return failed(prev, form, { error: 'noChanges' });
    await api.update(id.data, body);
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`/dados/${id.data}?feito=saved`);
}

/**
 * Valores colados (folha de cálculo ou o CSV exportado): cada linha com problema fica
 * assinalada e nada se guarda; sem problemas, substituem o histórico.
 */
export async function saveIndicatorValuesAction(
  prev: ValuesState,
  form: FormData,
): Promise<ValuesState> {
  const id = idSchema.safeParse(text(form, 'id'));
  const frequency = indicatorFrequencySchema.safeParse(text(form, 'frequency'));
  if (!id.success || !frequency.success) return { error: 'notFound' };
  const { values, errors } = parseIndicatorValues(text(form, 'values'), frequency.data);
  if (errors.length > 0) return failed(prev, form, { error: 'import', lines: errors });
  if (values.length === 0) return failed(prev, form, { error: 'noValues' });
  try {
    await (await authedApi()).admin.indicators.putValues(id.data, { values });
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`/dados/${id.data}?feito=values`);
}

const CODES: Partial<Record<string, string>> = {
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
  NOT_FOUND: 'notFound',
};

/** Motivo da recusa: o do indicador (ex.: `values`, `locked`) ou o código geral. */
function errorKey(e: unknown) {
  if (!(e instanceof ApiClientError)) return 'unavailable';
  return e.details[0]?.issue === 'required' && e.details[0]?.path === 'values'
    ? 'values'
    : (e.details[0]?.issue ?? CODES[e.code] ?? 'unavailable');
}

/** Publicar, arquivar ou apagar: volta à página com o resultado no URL (sem JavaScript). */
export async function indicatorCommandAction(form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command');
  if (!id.success || !['publish', 'archive', 'delete'].includes(command)) {
    redirect('/dados?erro=unavailable');
  }
  const indicatorId = id.data ?? '';
  const api = (await authedApi()).admin.indicators;
  let error: string | null = null;
  try {
    if (command === 'publish') await api.publish(indicatorId);
    else if (command === 'archive') await api.archive(indicatorId);
    else await api.remove(indicatorId);
  } catch (e) {
    error = errorKey(e);
  }
  if (!error && command === 'delete') redirect('/dados?feito=deleted');
  const done = command === 'publish' ? 'published' : 'archived';
  redirect(`/dados/${indicatorId}?${error ? `erro=${error}` : `feito=${done}`}`);
}
