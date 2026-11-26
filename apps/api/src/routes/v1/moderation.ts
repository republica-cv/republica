import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  hideCommentSchema,
  idParamsSchema,
  moderationItemSchema,
  moderationPageSchema,
  moderationQuerySchema,
  suspendUserSchema,
  userParamsSchema,
  type ModerationItem,
  type ReportCategory,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../lib/cursor.ts';
import { ApiHttpError } from '../../lib/errors.ts';
import type { Notifier } from '../../notifications/notifier.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
};

const select = {
  id: true,
  body: true,
  status: true,
  hiddenReason: true,
  createdAt: true,
  isDemo: true,
  author: { select: { id: true, status: true, profile: { select: { displayName: true } } } },
  proposal: { select: { slug: true, title: true } },
  debate: { select: { slug: true, title: true } },
  // Só denúncias abertas, e nunca quem denunciou.
  reports: {
    where: { status: 'open' },
    select: { category: true, note: true },
    orderBy: { createdAt: 'desc' },
  },
} as const satisfies Prisma.CommentSelect;
type Row = Prisma.CommentGetPayload<{ select: typeof select }>;

const NOTES_MAX = 5;

function toItem(row: Row): ModerationItem {
  const categories: Partial<Record<ReportCategory, number>> = {};
  for (const r of row.reports) categories[r.category] = (categories[r.category] ?? 0) + 1;
  return {
    comment: {
      id: row.id,
      body: row.body,
      status: row.status,
      hiddenReason: row.hiddenReason,
      createdAt: row.createdAt.toISOString(),
      isDemo: row.isDemo,
      author: row.author
        ? {
            id: row.author.id,
            displayName: row.author.profile?.displayName ?? null,
            status: row.author.status,
          }
        : null,
      proposal: row.proposal,
      debate: row.debate,
    },
    reports: {
      open: row.reports.length,
      categories,
      notes: row.reports
        .map((r) => r.note)
        .filter((n): n is string => Boolean(n))
        .slice(0, NOTES_MAX),
    },
  };
}

/**
 * Moderação humana (entrega 2.4, especificação §27). `comment:moderate` decide sobre
 * comentários (ocultar com motivo, restaurar, manter); `user:manage` suspende contas.
 * Cada decisão fica em audit_logs, com o estado antes e depois. Nenhuma decisão é
 * automática.
 */
export const moderationRoutes: FastifyPluginAsyncZod<{ db: Database; notifier: Notifier }> = async (
  app,
  { db, notifier },
) => {
  app.get(
    '/admin/moderation/comments',
    {
      config: { access: { permission: 'comment:moderate' } },
      schema: {
        tags: ['moderação'],
        summary: 'Comentários com denúncias abertas, ou ocultados (para restaurar)',
        querystring: moderationQuerySchema,
        response: { 200: moderationPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { view, limit, cursor } = request.query;
      let after: Prisma.CommentWhereInput = {};
      if (cursor) {
        const { publishedAt: at, id } = decodeCursor(cursor);
        after = { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: id } }] };
      }
      const where: Prisma.CommentWhereInput =
        view === 'hidden'
          ? { status: 'hidden' }
          : { status: 'visible', reports: { some: { status: 'open' } } };
      const rows = await db.comment.findMany({
        where: { AND: [where, after] },
        select,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      reply.header('cache-control', 'private, no-store');
      return {
        data: page.map(toItem),
        nextCursor:
          rows.length > limit && last
            ? encodeCursor({ publishedAt: last.createdAt, id: last.id })
            : null,
      };
    },
  );

  /** Mudança de estado de um comentário, com as denúncias abertas e a auditoria. */
  async function decide(
    request: FastifyRequest,
    id: string,
    action: 'hide' | 'restore' | 'dismiss',
    category?: ReportCategory,
  ) {
    const p = requirePrincipal(request);
    const item = await db.$transaction(async (tx) => {
      const current = await tx.comment.findUnique({ where: { id }, select });
      if (!current) throw new ApiHttpError('NOT_FOUND');
      const allowed =
        action === 'restore' ? current.status === 'hidden' : current.status === 'visible';
      if (!allowed) throw new ApiHttpError('CONFLICT');

      if (action !== 'restore') {
        await tx.report.updateMany({
          where: { commentId: id, status: 'open' },
          data: {
            status: action === 'hide' ? 'resolved' : 'dismissed',
            resolvedById: p.userId,
            resolvedAt: new Date(),
          },
        });
      }
      if (action !== 'dismiss') {
        await tx.comment.update({
          where: { id },
          data:
            action === 'hide'
              ? { status: 'hidden', hiddenReason: category ?? null }
              : { status: 'visible', hiddenReason: null },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: p.userId,
          action: `comment.${action}`,
          entityType: 'comment',
          entityId: id,
          before: { status: current.status, openReports: current.reports.length },
          after: {
            status: action === 'hide' ? 'hidden' : 'visible',
            ...(category && { reason: category }),
          },
          requestId: request.id,
        },
      });
      const updated = await tx.comment.findUniqueOrThrow({ where: { id }, select });
      return toItem(updated);
    });
    // Quem escreveu fica a saber que o comentário foi ocultado (com o motivo) ou restaurado.
    const author = item.comment.author;
    if (author && action !== 'dismiss') {
      await notifier.notify([
        {
          userId: author.id,
          type: action === 'hide' ? 'comment.hidden' : 'comment.restored',
          data: {
            ...(item.comment.proposal && {
              proposalSlug: item.comment.proposal.slug,
              proposalTitle: item.comment.proposal.title,
            }),
            ...(item.comment.debate && {
              debateSlug: item.comment.debate.slug,
              debateTitle: item.comment.debate.title,
            }),
            ...(category && { reason: category }),
          },
        },
      ]);
    }
    return item;
  }

  const commentAction = (summary: string) => ({
    config: { access: { permission: 'comment:moderate' as const } },
    schema: {
      tags: ['moderação'],
      summary,
      params: idParamsSchema,
      response: { 200: moderationItemSchema, ...errors },
    },
  });

  app.post(
    '/admin/moderation/comments/:id/hide',
    {
      config: { access: { permission: 'comment:moderate' } },
      schema: {
        tags: ['moderação'],
        summary: 'Ocultar um comentário (com motivo); resolve as denúncias abertas',
        params: idParamsSchema,
        body: hideCommentSchema,
        response: { 200: moderationItemSchema, ...errors },
      },
    },
    async (request) => decide(request, request.params.id, 'hide', request.body.category),
  );

  app.post(
    '/admin/moderation/comments/:id/restore',
    commentAction('Restaurar um comentário ocultado'),
    async (request) => decide(request, request.params.id, 'restore'),
  );

  app.post(
    '/admin/moderation/comments/:id/dismiss',
    commentAction('Manter o comentário e arquivar as denúncias abertas'),
    async (request) => decide(request, request.params.id, 'dismiss'),
  );

  // ───────────── Contas (user:manage): suspender e reativar ─────────────

  async function setStatus(
    request: FastifyRequest,
    userId: string,
    status: 'suspended' | 'active',
    reason?: string,
  ) {
    const p = requirePrincipal(request);
    if (userId === p.userId) throw new ApiHttpError('FORBIDDEN');
    const changed = await db.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          status: true,
          deletedAt: true,
          roles: { where: { revokedAt: null }, select: { roleKey: true } },
        },
      });
      if (!user || user.deletedAt) throw new ApiHttpError('NOT_FOUND');
      // A conta máxima não se suspende por aqui (evita bloquear a administração).
      if (status === 'suspended' && user.roles.some((r) => r.roleKey === 'SUPER_ADMIN')) {
        throw new ApiHttpError('FORBIDDEN');
      }
      if (user.status === status) return false;
      await tx.user.update({ where: { id: userId }, data: { status } });
      await tx.auditLog.create({
        data: {
          actorId: p.userId,
          action: status === 'suspended' ? 'user.suspend' : 'user.reactivate',
          entityType: 'user',
          entityId: userId,
          before: { status: user.status },
          after: { status, ...(reason && { reason }) },
          requestId: request.id,
        },
      });
      return true;
    });
    // Alerta de segurança (não se desliga): sobretudo por email, porque suspensa não entra.
    if (changed) {
      await notifier.notify([
        {
          userId,
          type: status === 'suspended' ? 'account.suspended' : 'account.reactivated',
          data: {},
        },
      ]);
    }
  }

  app.post(
    '/admin/users/:userId/suspend',
    {
      config: { access: { permission: 'user:manage' } },
      schema: {
        tags: ['moderação'],
        summary: 'Suspender uma conta (bloqueia logo o acesso; motivo na auditoria)',
        params: userParamsSchema,
        body: suspendUserSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      await setStatus(request, request.params.userId, 'suspended', request.body.reason);
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/admin/users/:userId/reactivate',
    {
      config: { access: { permission: 'user:manage' } },
      schema: {
        tags: ['moderação'],
        summary: 'Reativar uma conta suspensa',
        params: userParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      await setStatus(request, request.params.userId, 'active');
      return reply.status(204).send(null);
    },
  );
};
