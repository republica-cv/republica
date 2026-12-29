import type { Database, Prisma } from '@republica/database';
import {
  NOTIFICATION_DEFAULTS,
  NOTIFICATION_TYPES,
  type NotificationCategory,
  type NotificationData,
  type NotificationType,
} from '@republica/validation';
import type { FastifyBaseLogger } from 'fastify';
import type { EmailSender } from '../email/sender.ts';
import { notificationEmail } from '../email/templates.ts';
import { FIRST_ORGANIZATION_SLUG, sectionPath, webPath } from '@republica/deep-links';

export interface NotifyEvent {
  userId: string;
  type: NotificationType;
  data: NotificationData;
}

/** Cria notificações (dentro da app e por email) conforme as preferências de cada pessoa. */
export interface Notifier {
  /** Nunca falha: um erro (ex.: SMTP em baixo) fica no log e a ação principal segue. */
  notify(events: NotifyEvent[]): Promise<void>;
}

/** Preferência efetiva: a guardada ou a por defeito; `security` está sempre ligada. */
export async function preferenceOf(
  db: Database,
  userId: string,
  category: NotificationCategory,
): Promise<{ inApp: boolean; email: boolean }> {
  const defaults = NOTIFICATION_DEFAULTS[category];
  if (defaults.locked) return { inApp: true, email: true };
  const saved = await db.notificationPreference.findUnique({
    where: { userId_category: { userId, category } },
    select: { inApp: true, email: true },
  });
  return saved ?? { inApp: defaults.inApp, email: defaults.email };
}

/** Para onde a notificação leva, no site. */
export function linkFor(
  type: NotificationType,
  data: NotificationData,
  webUrl: string,
  consoleUrl: string | null = null,
) {
  // A decisão sobre uma organização (3B.4): leva ao painel das organizações.
  if (type.startsWith('organization.')) {
    return consoleUrl && data.organizationSlug
      ? `${consoleUrl}/${encodeURIComponent(data.organizationSlug)}`
      : null;
  }
  if (type.startsWith('membership.')) {
    return `${webUrl}${sectionPath('membership', data.organizationSlug ?? FIRST_ORGANIZATION_SLUG)}`;
  }
  if (type === 'account.reactivated') return `${webUrl}/entrar`;
  if (type === 'account.suspended') return null;
  if (data.debateSlug) return `${webUrl}/agora/debates/${encodeURIComponent(data.debateSlug)}`;
  if (data.groupSlug) return `${webUrl}/agora/grupos/${encodeURIComponent(data.groupSlug)}`;
  if (data.eventSlug) return `${webUrl}${webPath({ kind: 'event', slug: data.eventSlug })}`;
  if (data.opportunitySlug) {
    return `${webUrl}/participar/voluntario/${encodeURIComponent(data.opportunitySlug)}`;
  }
  return data.proposalSlug
    ? `${webUrl}${webPath({ kind: 'proposal', slug: data.proposalSlug })}`
    : null;
}

export function createNotifier(options: {
  db: Database;
  /** null: sem email (staging/produção sem SMTP); só dentro da app. */
  email: EmailSender | null;
  publicWebUrl: string;
  /** Painel das organizações (ligações das notificações das organizações). */
  consoleUrl?: string | null;
  log: FastifyBaseLogger;
}): Notifier {
  const { db, email, publicWebUrl, consoleUrl = null, log } = options;

  async function deliver({ userId, type, data }: NotifyEvent) {
    const category = NOTIFICATION_TYPES[type];
    const pref = await preferenceOf(db, userId, category);
    if (pref.inApp) {
      await db.notification.create({
        data: { userId, category, type, data: data as Prisma.InputJsonValue },
      });
    }
    if (!pref.email || !email) return;
    // O email vive no fornecedor de autenticação (auth.users), nunca nas nossas tabelas.
    const [account] = await db.$queryRaw<{ email: string | null }[]>`
      select email from auth.users where id = ${userId}::uuid`;
    if (!account?.email) return;
    const prefs = await db.userPreferences.findUnique({
      where: { userId },
      select: { locale: true },
    });
    await email.send(
      notificationEmail(
        prefs?.locale ?? 'pt-PT',
        account.email,
        type,
        data,
        linkFor(type, data, publicWebUrl, consoleUrl),
      ),
    );
  }

  return {
    async notify(events) {
      for (const event of events) {
        try {
          await deliver(event);
        } catch (err) {
          log.warn({ err, type: event.type }, 'Notificação: não foi possível entregar');
        }
      }
    },
  };
}

/** Sem notificações (testes que não as verificam). */
export const silentNotifier: Notifier = { notify: async () => undefined };
