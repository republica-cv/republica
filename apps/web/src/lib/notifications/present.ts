import type { Notification } from '@republica/validation';
import { FIRST_ORGANIZATION_SLUG, sectionPath, webPath } from '@republica/deep-links';

/** Para onde leva cada notificação no site (caminho interno, sem idioma). */
export function notificationHref(n: Notification): string {
  if (n.type.startsWith('membership.')) {
    return sectionPath('membership', n.data.organizationSlug ?? FIRST_ORGANIZATION_SLUG);
  }
  if (n.type.startsWith('account.')) return '/perfil';
  if (n.data.debateSlug) return `/agora/debates/${encodeURIComponent(n.data.debateSlug)}`;
  if (n.data.groupSlug) return `/agora/grupos/${encodeURIComponent(n.data.groupSlug)}`;
  if (n.data.eventSlug) return webPath({ kind: 'event', slug: n.data.eventSlug });
  if (n.data.opportunitySlug) {
    return `/participar/voluntario/${encodeURIComponent(n.data.opportunitySlug)}`;
  }
  return n.data.proposalSlug
    ? webPath({ kind: 'proposal', slug: n.data.proposalSlug })
    : '/notificacoes';
}

/** Chave do texto em `notifications.types` (ex.: comment.reply → types.comment.reply). */
export const notificationTextKey = (n: Notification) => `types.${n.type}` as const;
