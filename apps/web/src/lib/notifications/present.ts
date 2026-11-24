import type { Notification } from '@republica/validation';

/** Para onde leva cada notificação no site (caminho interno, sem idioma). */
export function notificationHref(n: Notification): string {
  if (n.type.startsWith('membership.')) return '/participar/membro';
  if (n.type.startsWith('account.')) return '/perfil';
  return n.data.proposalSlug
    ? `/propostas/${encodeURIComponent(n.data.proposalSlug)}`
    : '/notificacoes';
}

/** Chave do texto em `notifications.types` (ex.: comment.reply → types.comment.reply). */
export const notificationTextKey = (n: Notification) => `types.${n.type}` as const;
