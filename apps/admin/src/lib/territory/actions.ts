'use server';

import { ApiClientError } from '@republica/api-client';
import { chapterCreateSchema, communityCreateSchema, idSchema } from '@republica/validation';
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
 * Território no painel (entrega 3.3c): núcleos locais (equipa e coordenação regional, cada
 * uma no seu território) e comunidades da diáspora (equipa nacional). Só funções e email
 * genérico, nunca pessoas. Validação local com os mesmos esquemas Zod da API; a API volta
 * a validar e decide permissões e território (fora dele: `out_of_scope`). Tudo fica na
 * auditoria (API).
 */

export type UnitKind = 'chapter' | 'community';
const PATH: Record<UnitKind, string> = {
  chapter: '/territorio',
  community: '/territorio/comunidades',
};

const failed = (prev: EditorState, form: FormData, state: EditorState): EditorState => ({
  ...state,
  values: formValues(form),
  attempt: (prev.attempt ?? 0) + 1,
});

/** "Coordenação, Comunicação" → ["Coordenação", "Comunicação"]. */
const list = (value: string) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

function common(form: FormData) {
  return {
    name: text(form, 'name'),
    description: text(form, 'description'),
    email: text(form, 'email') || null,
    functions: list(text(form, 'functions')),
  };
}

/** Erros das listas junto ao campo, e mensagens próprias para funções e email. */
function fieldErrors(fields: Record<string, string>) {
  for (const key of Object.keys(fields)) {
    const root = key.split('.')[0] ?? key;
    if (root !== key) fields[root] ??= fields[key] ?? 'invalid';
  }
  if (fields.functions) fields.functions = 'territoryFunctions';
  if (fields.email) fields.email = 'invalidEmail';
  return fields;
}

function parseChapter(form: FormData) {
  const data = { ...common(form), municipality: text(form, 'municipality') };
  const parsed = chapterCreateSchema.safeParse(data);
  return parsed.success
    ? ({ ok: true, data: parsed.data } as const)
    : ({ ok: false, fields: fieldErrors(zodFieldErrors(parsed.error, data)) } as const);
}

function parseCommunity(form: FormData) {
  const data = { ...common(form), country: text(form, 'country') };
  const parsed = communityCreateSchema.safeParse(data);
  return parsed.success
    ? ({ ok: true, data: parsed.data } as const)
    : ({ ok: false, fields: fieldErrors(zodFieldErrors(parsed.error, data)) } as const);
}

function apiFailure(e: unknown): EditorState {
  if (e instanceof ApiClientError && e.details.some((d) => d.issue === 'out_of_scope')) {
    return { error: 'form', fields: { municipality: 'outOfScope' } };
  }
  return apiErrorState(e);
}

export async function createChapterAction(prev: EditorState, form: FormData): Promise<EditorState> {
  const result = parseChapter(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  let id: string;
  try {
    id = (await (await authedApi()).admin.chapters.create(result.data)).id;
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${PATH.chapter}/${id}?feito=created`);
}

/** Guardar: envia-se o formulário inteiro (o histórico fica na auditoria). */
export async function updateChapterAction(prev: EditorState, form: FormData): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parseChapter(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  try {
    await (
      await authedApi()
    ).admin.chapters.update(id.data, {
      ...result.data,
      description: result.data.description ?? '',
      email: result.data.email ?? null,
    });
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${PATH.chapter}/${id.data}?feito=saved`);
}

export async function createCommunityAction(
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const result = parseCommunity(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  let id: string;
  try {
    id = (await (await authedApi()).admin.communities.create(result.data)).id;
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${PATH.community}/${id}?feito=created`);
}

export async function updateCommunityAction(
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parseCommunity(form);
  if (!result.ok) return failed(prev, form, { error: 'form', fields: result.fields });
  try {
    await (
      await authedApi()
    ).admin.communities.update(id.data, {
      ...result.data,
      description: result.data.description ?? '',
      email: result.data.email ?? null,
    });
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${PATH.community}/${id.data}?feito=saved`);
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

type Command = 'publish' | 'archive' | 'delete';
const COMMANDS: readonly Command[] = ['publish', 'archive', 'delete'];

/** Publicar, arquivar ou apagar um rascunho nunca publicado: volta com o resultado. */
export async function territoryCommandAction(form: FormData) {
  const kind: UnitKind = text(form, 'kind') === 'community' ? 'community' : 'chapter';
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command') as Command;
  // Comunidades: não se apagam (só se arquivam).
  if (!id.success || !COMMANDS.includes(command) || (kind === 'community' && command === 'delete'))
    redirect(`${PATH[kind]}?erro=unavailable`);
  const unitId = id.data ?? '';
  const admin = (await authedApi()).admin;
  const api = kind === 'chapter' ? admin.chapters : admin.communities;
  let outcome = '';
  let deleted = false;
  try {
    if (command === 'publish') {
      await api.publish(unitId);
      outcome = 'feito=published';
    } else if (command === 'archive') {
      await api.archive(unitId);
      outcome = 'feito=archived';
    } else {
      await admin.chapters.remove(unitId);
      deleted = true;
    }
  } catch (e) {
    outcome = `erro=${errorKey(e)}`;
  }
  if (deleted) redirect(`${PATH[kind]}?feito=deleted`);
  redirect(`${PATH[kind]}/${unitId}?${outcome}`);
}
