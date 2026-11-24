'use server';

import { ApiClientError } from '@republica/api-client';
import { idSchema, reportCategorySchema, suspendUserSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';

const ERRORS: Partial<Record<string, string>> = {
  NOT_FOUND: 'notFound',
  CONFLICT: 'conflict',
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
  VALIDATION_ERROR: 'invalid',
};

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const view = (form: FormData) => (text(form, 'vista') === 'hidden' ? 'hidden' : 'reported');

/** Volta à lista com o resultado no URL (funciona sem JavaScript; a lista atualiza-se). */
async function run(form: FormData, done: string, act: () => Promise<unknown>): Promise<never> {
  let outcome: string;
  try {
    await act();
    outcome = `feito=${done}`;
  } catch (e) {
    const key = e instanceof ApiClientError ? ERRORS[e.code] : undefined;
    outcome = `erro=${key ?? 'unavailable'}`;
  }
  const base = view(form) === 'hidden' ? '/moderacao?vista=hidden&' : '/moderacao?';
  redirect(`${base}${outcome}`);
}

/**
 * Decisões de moderação (entrega 2.4). A API decide se a conta pode (comment:moderate;
 * suspender exige user:manage) e regista cada decisão na auditoria.
 */
export async function moderateCommentAction(form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const action = text(form, 'action');
  if (!id.success || !['hide', 'dismiss', 'restore'].includes(action)) {
    redirect('/moderacao?erro=unavailable');
  }
  const api = (await authedApi()).admin.moderation;
  if (action === 'hide') {
    const category = reportCategorySchema.safeParse(text(form, 'category'));
    if (!category.success) redirect('/moderacao?erro=invalid');
    return run(form, 'hide', () => api.hide(id.data, category.data));
  }
  return run(form, action, () =>
    action === 'restore' ? api.restore(id.data) : api.dismiss(id.data),
  );
}

export async function suspendUserAction(form: FormData) {
  const userId = idSchema.safeParse(text(form, 'userId'));
  const body = suspendUserSchema.safeParse({ reason: text(form, 'reason') });
  if (!userId.success || !body.success) redirect('/moderacao?erro=invalid');
  const api = (await authedApi()).admin.users;
  return run(form, 'suspend', () => api.suspend(userId.data, body.data.reason));
}

export async function reactivateUserAction(form: FormData) {
  const userId = idSchema.safeParse(text(form, 'userId'));
  if (!userId.success) redirect('/moderacao?erro=unavailable');
  const api = (await authedApi()).admin.users;
  return run(form, 'reactivate', () => api.reactivate(userId.data));
}
