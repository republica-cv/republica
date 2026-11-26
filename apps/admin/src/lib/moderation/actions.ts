'use server';

import { ApiClientError } from '@republica/api-client';
import { idSchema, reportCategorySchema, suspendUserSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';
import { moderationPath, type ModerationKind } from './paths';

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
const kind = (form: FormData): ModerationKind => {
  const value = text(form, 'tipo');
  return value === 'debates' || value === 'groups' ? value : 'comments';
};
const back = (form: FormData, outcome: Record<string, string>) =>
  moderationPath({ kind: kind(form), view: view(form), outcome });

/** Volta à lista com o resultado no URL (funciona sem JavaScript; a lista atualiza-se). */
async function run(form: FormData, done: string, act: () => Promise<unknown>): Promise<never> {
  let outcome: Record<string, string>;
  try {
    await act();
    outcome = { feito: done };
  } catch (e) {
    const key = e instanceof ApiClientError ? ERRORS[e.code] : undefined;
    outcome = { erro: key ?? 'unavailable' };
  }
  redirect(back(form, outcome));
}

/**
 * Decisões de moderação: comentários (entrega 2.4), debates e grupos da Ágora (2.8). A API
 * decide se a conta pode (comment:moderate; suspender exige user:manage) e regista cada
 * decisão na auditoria.
 */
export async function moderateAction(form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const action = text(form, 'action');
  if (!id.success || (action !== 'hide' && action !== 'dismiss' && action !== 'restore')) {
    redirect(back(form, { erro: 'unavailable' }));
  }
  const category = reportCategorySchema.safeParse(text(form, 'category'));
  if (action === 'hide' && !category.success) redirect(back(form, { erro: 'invalid' }));
  const { moderation, agora } = (await authedApi()).admin;
  const target = kind(form);
  return run(form, action, () => {
    if (target === 'debates') return agora.decideDebate(id.data, action, category.data);
    if (target === 'groups') return agora.decideGroup(id.data, action, category.data);
    if (action === 'hide' && category.success) return moderation.hide(id.data, category.data);
    return action === 'restore' ? moderation.restore(id.data) : moderation.dismiss(id.data);
  });
}

export async function suspendUserAction(form: FormData) {
  const userId = idSchema.safeParse(text(form, 'userId'));
  const body = suspendUserSchema.safeParse({ reason: text(form, 'reason') });
  if (!userId.success || !body.success) redirect(back(form, { erro: 'invalid' }));
  const api = (await authedApi()).admin.users;
  return run(form, 'suspend', () => api.suspend(userId.data, body.data.reason));
}

export async function reactivateUserAction(form: FormData) {
  const userId = idSchema.safeParse(text(form, 'userId'));
  if (!userId.success) redirect(back(form, { erro: 'unavailable' }));
  const api = (await authedApi()).admin.users;
  return run(form, 'reactivate', () => api.reactivate(userId.data));
}
