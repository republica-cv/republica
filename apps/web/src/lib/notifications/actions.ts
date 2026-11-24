'use server';

import {
  idSchema,
  NOTIFICATION_CATEGORIES,
  type UpdateNotificationPreferences,
} from '@republica/validation';
import { hasLocale } from 'next-intl';
import { cookies } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { hasAuthCookie } from '../auth/cookies';
import { safeNext } from '../auth/paths';
import { authedApi } from '../auth/server';

/**
 * Notificações na web (entrega 2.5). A API decide tudo (só as minhas; segurança sempre
 * ligada); aqui só se lê o formulário e se volta à página com o resultado no URL.
 */

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
};
function localeOf(form: FormData) {
  const value = text(form, 'locale');
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

/** Para o sino: quantas por ler (null sem sessão ou se a API falhar). */
export async function unreadCountAction(): Promise<number | null> {
  if (!hasAuthCookie((await cookies()).getAll().map((c) => c.name))) return null;
  try {
    return (await (await authedApi('pt-PT')).me.notifications.unreadCount()).count;
  } catch {
    return null;
  }
}

/** Abrir: marca como lida e segue para o destino (só caminhos internos). */
export async function openNotificationAction(form: FormData) {
  const locale = localeOf(form);
  const id = idSchema.safeParse(text(form, 'id'));
  const href = safeNext(text(form, 'href'), '/notificacoes');
  if (id.success) {
    await (await authedApi(locale)).me.notifications.markRead({ ids: [id.data] }).catch(() => null);
  }
  redirect({ href, locale });
}

export async function markAllReadAction(form: FormData) {
  const locale = localeOf(form);
  await (await authedApi(locale)).me.notifications.markRead({ all: true }).catch(() => null);
  redirect({ href: '/notificacoes?lidas=1', locale });
}

export async function updatePreferencesAction(form: FormData) {
  const locale = localeOf(form);
  const data: UpdateNotificationPreferences['data'] = NOTIFICATION_CATEGORIES.map((category) => ({
    category,
    inApp: form.get(`${category}:inApp`) === 'on',
    email: form.get(`${category}:email`) === 'on',
  }));
  let outcome = 'guardado=1';
  try {
    await (await authedApi(locale)).me.notifications.updatePreferences({ data });
  } catch {
    outcome = 'erro=1';
  }
  redirect({ href: `/perfil/notificacoes?${outcome}`, locale });
}
