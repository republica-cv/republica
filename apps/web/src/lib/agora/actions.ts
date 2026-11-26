'use server';

import { ApiClientError } from '@republica/api-client';
import {
  debateCreateSchema,
  groupCreateSchema,
  idSchema,
  slugSchema,
  type EndorsementState,
  type FollowState,
} from '@republica/validation';
import { hasLocale } from 'next-intl';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { signInPath } from '../auth/paths';
import { authedApi } from '../auth/server';
import { debatePath, groupPath } from './paths';

/**
 * Ágora na web (entrega 2.8b). A API decide tudo (sessão, permissões, limites, adesão ao
 * grupo); aqui só se lê o formulário com os mesmos esquemas e se traduzem os erros em
 * chaves de `agora.errors.*`.
 */

export interface AgoraFormState {
  /** Chave em `agora.errors.*`. */
  error?: string;
  fields?: Partial<Record<'title' | 'body' | 'name' | 'description', string>>;
  /** O que se escreveu (o texto não se perde se falhar). */
  values?: Record<string, string>;
  /** Muda a cada envio (volta a montar o formulário com os valores enviados). */
  attempt?: number;
}

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
};
function localeOf(form: FormData) {
  const value = text(form, 'locale');
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

const isUnauthorized = (e: unknown) => e instanceof ApiClientError && e.status === 401;

/** Erro da API → chave de texto (os campos já foram validados aqui). */
function errorKey(e: unknown): string {
  if (!(e instanceof ApiClientError)) return 'unavailable';
  if (e.code === 'RATE_LIMITED') return 'rateLimited';
  if (e.details.some((d) => d.issue === 'not_member')) return 'notMember';
  if (e.code === 'FORBIDDEN') return 'forbidden';
  return 'unavailable';
}

/** Primeiro problema de cada campo (curto, longo ou vazio). */
function fieldErrors<K extends string>(
  issues: readonly { path: PropertyKey[]; code: string }[],
  keys: Record<K, { short: string; long: string }>,
) {
  const fields: Partial<Record<K, string>> = {};
  for (const issue of issues) {
    const field = String(issue.path[0]) as K;
    if (!(field in keys) || fields[field]) continue;
    fields[field] = issue.code === 'too_big' ? keys[field].long : keys[field].short;
  }
  return fields;
}

export async function createDebateAction(
  prev: AgoraFormState,
  form: FormData,
): Promise<AgoraFormState> {
  const locale = localeOf(form);
  const values = { title: text(form, 'title'), body: text(form, 'body') };
  const attempt = (prev.attempt ?? 0) + 1;
  const groupId = text(form, 'groupId');
  const parsed = debateCreateSchema.safeParse({ ...values, ...(groupId && { groupId }) });
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error.issues, {
      title: { short: 'titleShort', long: 'titleLong' },
      body: { short: 'bodyEmpty', long: 'bodyLong' },
    });
    return Object.keys(fields).length > 0
      ? { fields, values, attempt }
      : { error: 'unavailable', values, attempt };
  }
  let slug: string;
  try {
    slug = (await (await authedApi(locale)).me.debates.create(parsed.data)).slug;
  } catch (e) {
    if (isUnauthorized(e)) redirect({ href: signInPath('/agora/debates/novo'), locale });
    return { error: errorKey(e), values, attempt };
  }
  return redirect({ href: debatePath(slug, { novo: '1' }), locale });
}

export async function createGroupAction(
  prev: AgoraFormState,
  form: FormData,
): Promise<AgoraFormState> {
  const locale = localeOf(form);
  const values = { name: text(form, 'name'), description: text(form, 'description') };
  const attempt = (prev.attempt ?? 0) + 1;
  const parsed = groupCreateSchema.safeParse(values);
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error.issues, {
      name: { short: 'nameShort', long: 'nameLong' },
      description: { short: 'descriptionEmpty', long: 'descriptionLong' },
    });
    return Object.keys(fields).length > 0
      ? { fields, values, attempt }
      : { error: 'unavailable', values, attempt };
  }
  let slug: string;
  try {
    slug = (await (await authedApi(locale)).me.groups.create(parsed.data)).slug;
  } catch (e) {
    if (isUnauthorized(e)) redirect({ href: signInPath('/agora/grupos/novo'), locale });
    const key = errorKey(e);
    return { error: key === 'forbidden' ? 'membersOnly' : key, values, attempt };
  }
  return redirect({ href: groupPath(slug, { novo: '1' }), locale });
}

/** Apagar um debate meu (a página pede confirmação antes). */
export async function deleteDebateAction(form: FormData) {
  const locale = localeOf(form);
  const id = idSchema.safeParse(text(form, 'debateId'));
  const slug = slugSchema.safeParse(text(form, 'slug'));
  if (!id.success || !slug.success) return redirect({ href: '/agora/debates', locale });
  try {
    await (await authedApi(locale)).me.debates.remove(id.data);
  } catch (e) {
    if (isUnauthorized(e)) redirect({ href: signInPath(debatePath(slug.data)), locale });
    return redirect({ href: debatePath(slug.data, { erro: 'apagar' }), locale });
  }
  return redirect({ href: '/agora/debates?apagado=1', locale });
}

/** Entrar ou sair de um grupo (formulário simples: funciona sem JavaScript). */
export async function groupMembershipAction(form: FormData) {
  const locale = localeOf(form);
  const id = idSchema.safeParse(text(form, 'groupId'));
  const slug = slugSchema.safeParse(text(form, 'slug'));
  if (!id.success || !slug.success) return redirect({ href: '/agora/grupos', locale });
  const join = text(form, 'join') === '1';
  try {
    const api = (await authedApi(locale)).me.groups;
    await (join ? api.join(id.data) : api.leave(id.data));
  } catch (e) {
    if (isUnauthorized(e)) redirect({ href: signInPath(groupPath(slug.data)), locale });
    return redirect({ href: groupPath(slug.data, { erro: 'adesao' }), locale });
  }
  return redirect({ href: groupPath(slug.data), locale });
}

export type ToggleResult<T> = { ok: true; data: T } | { ok: false; signedOut: boolean };

/** Apoiar ou retirar o apoio a um debate. */
export async function endorseDebateAction(
  debateId: unknown,
  endorse: boolean,
): Promise<ToggleResult<EndorsementState>> {
  const id = idSchema.safeParse(debateId);
  if (!id.success || typeof endorse !== 'boolean') return { ok: false, signedOut: false };
  try {
    const api = (await authedApi('pt-PT')).me.debates;
    return { ok: true, data: await (endorse ? api.endorse(id.data) : api.withdraw(id.data)) };
  } catch (e) {
    return { ok: false, signedOut: isUnauthorized(e) };
  }
}

/** Seguir ou deixar de seguir um debate (avisos dos comentários novos). */
export async function followDebateAction(
  debateId: unknown,
  follow: boolean,
): Promise<ToggleResult<FollowState>> {
  const id = idSchema.safeParse(debateId);
  if (!id.success || typeof follow !== 'boolean') return { ok: false, signedOut: false };
  try {
    const api = (await authedApi('pt-PT')).me.debates;
    return { ok: true, data: await (follow ? api.follow(id.data) : api.unfollow(id.data)) };
  } catch (e) {
    return { ok: false, signedOut: isUnauthorized(e) };
  }
}
