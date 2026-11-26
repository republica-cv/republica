'use server';

import { ApiClientError, createApiClient } from '@republica/api-client';
import {
  createCommentSchema,
  createReportSchema,
  idSchema,
  slugSchema,
  type Comment,
  type CommentThread,
} from '@republica/validation';
import { cookies } from 'next/headers';
import { hasAuthCookie } from '../auth/cookies';
import { authedApi } from '../auth/server';
import { config } from '../config';

/**
 * Comentários na web (entrega 2.4; debates da Ágora, 2.8). A página da proposta está em
 * cache (ISR): a lista pede-se aqui, sem cache, com a sessão quando existe (para marcar os
 * meus). Os erros voltam como chaves de `comments.errors.*`.
 */

export type CommentsPage =
  { ok: true; signedIn: boolean; data: CommentThread[]; nextCursor: string | null } | { ok: false };
export type CommentResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function hasSession() {
  return hasAuthCookie((await cookies()).getAll().map((c) => c.name));
}

const errorKey = (e: unknown): string => {
  if (!(e instanceof ApiClientError)) return 'unavailable';
  if (e.code === 'RATE_LIMITED') return 'rateLimited';
  if (e.details.some((d) => d.issue === 'own')) return 'own';
  return 'unavailable';
};

export async function listCommentsAction(
  slug: unknown,
  cursor?: unknown,
  kind: unknown = 'proposal',
): Promise<CommentsPage> {
  const s = slugSchema.safeParse(slug);
  if (!s.success) return { ok: false };
  const c = typeof cursor === 'string' && cursor.length < 300 ? cursor : undefined;
  const signedIn = await hasSession();
  try {
    const api = signedIn
      ? await authedApi('pt-PT')
      : createApiClient({ baseUrl: config.apiUrl, requestInit: { cache: 'no-store' } });
    const query = { ...(c && { cursor: c }) };
    // Debates da Ágora (2.8) ou propostas.
    const page =
      kind === 'debate'
        ? await api.debates.comments(s.data, query)
        : await api.proposals.comments(s.data, query);
    return { ok: true, signedIn, ...page };
  } catch {
    return { ok: false };
  }
}

export async function createCommentAction(input: unknown): Promise<CommentResult<Comment>> {
  const parsed = createCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'empty' };
  try {
    return { ok: true, data: await (await authedApi('pt-PT')).me.comments.create(parsed.data) };
  } catch (e) {
    return { ok: false, error: errorKey(e) };
  }
}

export async function deleteCommentAction(id: unknown): Promise<CommentResult<null>> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: 'unavailable' };
  try {
    await (await authedApi('pt-PT')).me.comments.remove(parsed.data);
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: errorKey(e) };
  }
}

/** Denunciar um comentário, um debate ou um grupo (2.8). */
export async function reportAction(input: unknown): Promise<CommentResult<null>> {
  const parsed = createReportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'category' };
  try {
    await (await authedApi('pt-PT')).me.comments.report(parsed.data);
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: errorKey(e) };
  }
}
