import { z } from 'zod';
import { idSchema, paginationQuerySchema } from './common';
import { pageSchema } from './content';

/**
 * Notificações (entrega 2.5, especificação §38): dentro da app e por email, com
 * preferências por categoria e canal. O texto não vem da API: cada app traduz pelo
 * `type`, com os dados de `data`, no idioma de quem lê. Sem notificações excessivas: por
 * defeito, o email só para o que importa.
 */

export const NOTIFICATION_CATEGORIES = [
  'replies',
  'membership',
  'moderation',
  'security',
  'following',
  'events',
  'volunteering',
  'organizations',
] as const;
export const notificationCategorySchema = z.enum(NOTIFICATION_CATEGORIES);
export type NotificationCategory = z.infer<typeof notificationCategorySchema>;

/** Tipo → categoria. Cada tipo tem texto próprio em `notifications.types.<tipo>`. */
export const NOTIFICATION_TYPES = {
  'comment.reply': 'replies',
  'membership.approved': 'membership',
  'membership.rejected': 'membership',
  'comment.hidden': 'moderation',
  'comment.restored': 'moderation',
  'debate.comment': 'following',
  'debate.hidden': 'moderation',
  'debate.restored': 'moderation',
  'group.hidden': 'moderation',
  'group.restored': 'moderation',
  'event.updated': 'events',
  'event.cancelled': 'events',
  'volunteer.match': 'volunteering',
  'volunteer.applied': 'volunteering',
  'volunteer.accepted': 'volunteering',
  'volunteer.declined': 'volunteering',
  'organization.verified': 'organizations',
  'organization.rejected': 'organizations',
  'organization.suspended': 'organizations',
  'organization.reactivated': 'organizations',
  'organization.archived': 'organizations',
  'account.suspended': 'security',
  'account.reactivated': 'security',
} as const satisfies Record<string, NotificationCategory>;
export type NotificationType = keyof typeof NOTIFICATION_TYPES;
export const notificationTypeSchema = z.enum(
  Object.keys(NOTIFICATION_TYPES) as [NotificationType, ...NotificationType[]],
);

/** Por defeito: tudo dentro da app; por email, só o que importa. `security` não se desliga. */
export const NOTIFICATION_DEFAULTS: Record<
  NotificationCategory,
  { inApp: boolean; email: boolean; locked: boolean }
> = {
  replies: { inApp: true, email: false, locked: false },
  membership: { inApp: true, email: true, locked: false },
  moderation: { inApp: true, email: true, locked: false },
  security: { inApp: true, email: true, locked: true },
  // O que acontece no que se segue (2.8): só dentro da app, por defeito.
  following: { inApp: true, email: false, locked: false },
  // Eventos em que me inscrevi (2.9): mudança de hora ou local e cancelamento, também por
  // email (podem mudar planos de deslocação).
  events: { inApp: true, email: true, locked: false },
  // Voluntariado (2.10): oportunidades compatíveis e resposta às candidaturas.
  volunteering: { inApp: true, email: true, locked: false },
  // A decisão sobre a minha organização (3B.4): também por email (a base fica ativa ou não).
  organizations: { inApp: true, email: true, locked: false },
};

/** Dados para o texto e a ligação (nunca dados de outras pessoas além do nome público). */
export const notificationDataSchema = z.object({
  proposalSlug: z.string().optional(),
  proposalTitle: z.string().optional(),
  /** Nome de apresentação de quem respondeu (já público no comentário). */
  actorName: z.string().nullable().optional(),
  /** Motivo (categoria de denúncia) quando a moderação oculta. */
  reason: z.string().optional(),
  /** Motivo de uma recusa de adesão (o mesmo que a pessoa vê na página). */
  note: z.string().nullable().optional(),
  /** Debate e grupo da Ágora (2.8). */
  debateSlug: z.string().optional(),
  debateTitle: z.string().optional(),
  groupSlug: z.string().optional(),
  groupName: z.string().optional(),
  /** Evento da agenda (2.9): título escrito pela equipa. */
  eventSlug: z.string().optional(),
  eventTitle: z.string().optional(),
  /** Oportunidade de voluntariado (2.10): título escrito pela equipa. */
  opportunitySlug: z.string().optional(),
  opportunityTitle: z.string().optional(),
  /** Organização (3B.4): o nome é da própria organização de quem recebe. */
  organizationSlug: z.string().optional(),
  organizationName: z.string().optional(),
});
export type NotificationData = z.infer<typeof notificationDataSchema>;

export const notificationSchema = z.object({
  id: idSchema,
  category: notificationCategorySchema,
  type: notificationTypeSchema,
  data: notificationDataSchema,
  readAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Notification = z.infer<typeof notificationSchema>;
export const notificationPageSchema = pageSchema(notificationSchema);
export const notificationListQuerySchema = paginationQuerySchema.extend({
  /** Só as por ler. */
  unread: z.enum(['true', 'false']).optional(),
});
export const unreadCountSchema = z.object({ count: z.number().int().nonnegative() });

/** Marcar como lidas: algumas (até 100) ou todas. */
export const markReadSchema = z
  .object({ ids: z.array(idSchema).min(1).max(100).optional(), all: z.literal(true).optional() })
  .refine((v) => Boolean(v.ids) !== Boolean(v.all), { message: 'ids_or_all' });
export type MarkRead = z.infer<typeof markReadSchema>;

export const notificationPreferenceSchema = z.object({
  category: notificationCategorySchema,
  inApp: z.boolean(),
  email: z.boolean(),
  /** Não se pode desligar (alertas de segurança). */
  locked: z.boolean(),
});
export type NotificationPreference = z.infer<typeof notificationPreferenceSchema>;
export const notificationPreferencesSchema = z.object({
  data: z.array(notificationPreferenceSchema),
});

export const updateNotificationPreferencesSchema = z.object({
  data: z
    .array(
      z.object({
        category: notificationCategorySchema,
        inApp: z.boolean().optional(),
        email: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(NOTIFICATION_CATEGORIES.length),
});
export type UpdateNotificationPreferences = z.infer<typeof updateNotificationPreferencesSchema>;
