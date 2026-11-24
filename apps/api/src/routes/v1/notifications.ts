import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  markReadSchema,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_DEFAULTS,
  notificationListQuerySchema,
  notificationPageSchema,
  notificationPreferencesSchema,
  unreadCountSchema,
  updateNotificationPreferencesSchema,
  type Notification,
  type NotificationData,
  type NotificationPreference,
  type NotificationType,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../lib/cursor.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  429: apiErrorSchema,
};

const select = {
  id: true,
  category: true,
  type: true,
  data: true,
  readAt: true,
  createdAt: true,
} as const satisfies Prisma.NotificationSelect;
type Row = Prisma.NotificationGetPayload<{ select: typeof select }>;

const toNotification = (row: Row): Notification => ({
  id: row.id,
  category: row.category,
  type: row.type as NotificationType,
  data: (row.data ?? {}) as NotificationData,
  readAt: row.readAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

/**
 * Notificações da própria pessoa (entrega 2.5): lista (mais recentes primeiro), contagem
 * por ler, marcar como lidas e preferências por categoria e canal. Ninguém vê as de outra
 * pessoa.
 */
export const notificationRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  async function preferences(userId: string): Promise<NotificationPreference[]> {
    const saved = await db.notificationPreference.findMany({
      where: { userId },
      select: { category: true, inApp: true, email: true },
    });
    return NOTIFICATION_CATEGORIES.map((category) => {
      const defaults = NOTIFICATION_DEFAULTS[category];
      if (defaults.locked) return { category, inApp: true, email: true, locked: true };
      const row = saved.find((s) => s.category === category);
      return {
        category,
        inApp: row?.inApp ?? defaults.inApp,
        email: row?.email ?? defaults.email,
        locked: false,
      };
    });
  }

  app.get(
    '/me/notifications',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['notificações'],
        summary: 'As minhas notificações (mais recentes primeiro)',
        querystring: notificationListQuerySchema,
        response: { 200: notificationPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const { limit, cursor, unread } = request.query;
      let after: Prisma.NotificationWhereInput = {};
      if (cursor) {
        const { publishedAt: at, id } = decodeCursor(cursor);
        after = { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: id } }] };
      }
      const rows = await db.notification.findMany({
        where: { AND: [{ userId }, unread === 'true' ? { readAt: null } : {}, after] },
        select,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      reply.header('cache-control', 'private, no-store');
      return {
        data: page.map(toNotification),
        nextCursor:
          rows.length > limit && last
            ? encodeCursor({ publishedAt: last.createdAt, id: last.id })
            : null,
      };
    },
  );

  app.get(
    '/me/notifications/unread-count',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['notificações'],
        summary: 'Quantas notificações estão por ler',
        response: { 200: unreadCountSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      reply.header('cache-control', 'private, no-store');
      return { count: await db.notification.count({ where: { userId, readAt: null } }) };
    },
  );

  app.post(
    '/me/notifications/read',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['notificações'],
        summary: 'Marcar como lidas (algumas ou todas)',
        body: markReadSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const { ids } = request.body;
      await db.notification.updateMany({
        where: { userId, readAt: null, ...(ids && { id: { in: ids } }) },
        data: { readAt: new Date() },
      });
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/me/notification-preferences',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['notificações'],
        summary: 'Preferências por categoria e canal (com os valores por defeito)',
        response: { 200: notificationPreferencesSchema, ...errors },
      },
    },
    async (request) => ({ data: await preferences(requirePrincipal(request).userId) }),
  );

  app.put(
    '/me/notification-preferences',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['notificações'],
        summary: 'Alterar preferências (a segurança não se desliga)',
        body: updateNotificationPreferencesSchema,
        response: { 200: notificationPreferencesSchema, ...errors },
      },
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      const current = await preferences(userId);
      for (const change of request.body.data) {
        const now = current.find((c) => c.category === change.category);
        if (!now || now.locked) continue;
        const next = { inApp: change.inApp ?? now.inApp, email: change.email ?? now.email };
        await db.notificationPreference.upsert({
          where: { userId_category: { userId, category: change.category } },
          create: { userId, category: change.category, ...next },
          update: next,
        });
      }
      return { data: await preferences(userId) };
    },
  );
};
