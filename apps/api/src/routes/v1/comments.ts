import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  commentListQuerySchema,
  commentPageSchema,
  commentSchema,
  commentTargetParamsSchema,
  debateParamsSchema,
  createCommentSchema,
  createReportSchema,
  idParamsSchema,
  PUBLIC_PROPOSAL_STATUSES,
  reportReceivedSchema,
  type Comment,
  type NotificationData,
} from '@republica/validation';
import type { FastifyReply, FastifyRequest } from 'fastify';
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

/** Respostas por comentário (um só nível): as primeiras, por ordem. */
const REPLIES_MAX = 50;

const publicProposal = {
  visibility: 'public',
  deletedAt: null,
  publishedAt: { not: null },
  status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
} as const satisfies Prisma.ProposalWhereInput;

const select = {
  id: true,
  parentId: true,
  status: true,
  body: true,
  authorId: true,
  createdAt: true,
  author: { select: { profile: { select: { displayName: true } } } },
} as const satisfies Prisma.CommentSelect;
type Row = Prisma.CommentGetPayload<{ select: typeof select }>;

/** Alvo de um comentário: uma proposta pública ou um debate visível da Ágora (2.8). */
interface Target {
  where: { proposalId: string } | { debateId: string };
  /** Dados para as notificações (texto e ligação). */
  data: NotificationData;
  debateId: string | null;
}

/** Máximo de seguidores avisados de uma vez por cada comentário num debate. */
const FOLLOWERS_MAX = 1000;

/** O que o público vê: ocultado ou apagado fica sem texto (aparece só o aviso). */
const toComment = (row: Row, me: string | null): Comment => ({
  id: row.id,
  parentId: row.parentId,
  status: row.status,
  body: row.status === 'visible' ? row.body : null,
  author: row.authorId ? { displayName: row.author?.profile?.displayName ?? null } : null,
  createdAt: row.createdAt.toISOString(),
  mine: me !== null && row.authorId === me,
});

/**
 * Comentários (entrega 2.4): públicos nas propostas públicas e, desde a 2.8, nos debates
 * visíveis da Ágora (quem segue o debate é avisado), com respostas de um nível.
 * Comentar e denunciar exigem sessão (`comment:create`); a moderação é humana e fica na
 * auditoria (routes/v1/moderation.ts).
 */
export const commentRoutes: FastifyPluginAsyncZod<{ db: Database; notifier: Notifier }> = async (
  app,
  { db, notifier },
) => {
  /** Comentários de topo de um alvo, com as respostas (um nível). */
  async function list(
    target: Target['where'],
    request: FastifyRequest<{ Querystring: { limit: number; cursor?: string | undefined } }>,
    reply: FastifyReply,
  ) {
    const { limit, cursor } = request.query;
    let after: Prisma.CommentWhereInput = {};
    if (cursor) {
      const { publishedAt: at, id } = decodeCursor(cursor);
      after = { OR: [{ createdAt: { gt: at } }, { createdAt: at, id: { gt: id } }] };
    }
    const rows = await db.comment.findMany({
      where: { AND: [{ ...target, parentId: null }, after] },
      select: {
        ...select,
        replies: { select, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: REPLIES_MAX },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });
    const me = request.principal?.userId ?? null;
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    reply.header('cache-control', me ? 'private, no-store' : 'public, max-age=15');
    if (!me) reply.header('vary', 'Authorization');
    return {
      data: page.map((row) => ({
        ...toComment(row, me),
        replies: row.replies.map((r) => toComment(r, me)),
      })),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor({ publishedAt: last.createdAt, id: last.id })
          : null,
    };
  }

  app.get(
    '/proposals/:slug/comments',
    {
      // Pública; com sessão marca os comentários da própria pessoa (para os poder apagar).
      config: { access: 'optional' },
      schema: {
        tags: ['comentários'],
        summary: 'Comentários de uma proposta pública (mais antigos primeiro), com respostas',
        params: commentTargetParamsSchema,
        querystring: commentListQuerySchema,
        response: { 200: commentPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const proposal = await db.proposal.findFirst({
        where: { ...publicProposal, slug: request.params.slug },
        select: { id: true },
      });
      if (!proposal) throw new ApiHttpError('NOT_FOUND');
      return list({ proposalId: proposal.id }, request, reply);
    },
  );

  app.get(
    '/debates/:slug/comments',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['comentários'],
        summary: 'Comentários de um debate visível da Ágora (mais antigos primeiro), com respostas',
        params: debateParamsSchema,
        querystring: commentListQuerySchema,
        response: { 200: commentPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const debate = await db.debate.findFirst({
        where: { slug: request.params.slug, status: 'visible' },
        select: { id: true },
      });
      if (!debate) throw new ApiHttpError('NOT_FOUND');
      return list({ debateId: debate.id }, request, reply);
    },
  );

  /** Um alvo onde se pode comentar (ou denunciar comentários): proposta ou debate. */
  async function targetOf(v: { proposalId?: string | undefined; debateId?: string | undefined }) {
    if (v.debateId) {
      const debate = await db.debate.findFirst({
        where: { id: v.debateId, status: 'visible' },
        select: { id: true, slug: true, title: true },
      });
      if (!debate) throw new ApiHttpError('NOT_FOUND');
      return {
        where: { debateId: debate.id },
        data: { debateSlug: debate.slug, debateTitle: debate.title },
        debateId: debate.id,
      } satisfies Target;
    }
    const proposal = await db.proposal.findFirst({
      where: { ...publicProposal, id: v.proposalId ?? '' },
      select: { id: true, slug: true, title: true },
    });
    if (!proposal) throw new ApiHttpError('NOT_FOUND');
    return {
      where: { proposalId: proposal.id },
      data: { proposalSlug: proposal.slug, proposalTitle: proposal.title },
      debateId: null,
    } satisfies Target;
  }

  app.post(
    '/me/comments',
    {
      config: {
        access: { permission: 'comment:create' },
        // Contra inundações: no máximo 10 comentários por minuto (além do limite global).
        rateLimit: { max: 10, timeWindow: '1 minute' },
      },
      schema: {
        tags: ['comentários'],
        summary: 'Comentar uma proposta pública ou um debate (ou responder a um comentário)',
        body: createCommentSchema,
        response: { 201: commentSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const { parentId, body } = request.body;
      const target = await targetOf(request.body);
      let parentAuthor: string | null = null;
      if (parentId) {
        const parent = await db.comment.findUnique({
          where: { id: parentId },
          select: {
            proposalId: true,
            debateId: true,
            parentId: true,
            status: true,
            authorId: true,
          },
        });
        // Só se responde a um comentário visível do mesmo alvo, e só um nível.
        const sameTarget =
          'debateId' in target.where
            ? parent?.debateId === target.where.debateId
            : parent?.proposalId === target.where.proposalId;
        if (!parent || !sameTarget || parent.parentId !== null || parent.status !== 'visible') {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.parentId', issue: 'invalid' }]);
        }
        parentAuthor = parent.authorId;
      }
      const row = await db.comment.create({
        data: { ...target.where, parentId: parentId ?? null, authorId: userId, body },
        select,
      });
      const actorName = row.author?.profile?.displayName ?? null;
      // Quem escreveu o comentário original fica a saber (nunca quem responde a si próprio).
      const events: Parameters<Notifier['notify']>[0] = [];
      if (parentAuthor && parentAuthor !== userId) {
        events.push({
          userId: parentAuthor,
          type: 'comment.reply',
          data: { ...target.data, actorName },
        });
      }
      if (target.debateId) {
        // O debate sobe na lista "com atividade"; quem o segue fica a saber (nunca quem
        // comentou, nem quem já recebe o aviso da resposta).
        await db.debate.update({
          where: { id: target.debateId },
          data: { lastActivityAt: new Date() },
        });
        const followers = await db.follow.findMany({
          where: {
            debateId: target.debateId,
            userId: { notIn: [userId, ...(parentAuthor ? [parentAuthor] : [])] },
          },
          select: { userId: true },
          take: FOLLOWERS_MAX,
        });
        for (const f of followers) {
          events.push({
            userId: f.userId,
            type: 'debate.comment',
            data: { ...target.data, actorName },
          });
        }
      }
      if (events.length > 0) await notifier.notify(events);
      return reply.status(201).send(toComment(row, userId));
    },
  );

  app.delete(
    '/me/comments/:id',
    {
      config: { access: { permission: 'comment:create' } },
      schema: {
        tags: ['comentários'],
        summary: 'Apagar um comentário meu (o texto é apagado; as respostas ficam)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const updated = await db.comment.updateMany({
        where: { id: request.params.id, authorId: userId, status: { not: 'deleted' } },
        data: { status: 'deleted', body: '', hiddenReason: null },
      });
      if (updated.count === 0) {
        // Idempotente para o autor; de outra pessoa (ou inexistente): 404.
        const mine = await db.comment.count({
          where: { id: request.params.id, authorId: userId },
        });
        if (mine === 0) throw new ApiHttpError('NOT_FOUND');
      }
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/me/reports',
    {
      config: {
        access: { permission: 'comment:create' },
        rateLimit: { max: 20, timeWindow: '1 hour' },
      },
      schema: {
        tags: ['comentários'],
        summary:
          'Denunciar um comentário, um debate ou um grupo (uma vez por alvo; resposta sempre igual)',
        body: createReportSchema,
        response: { 202: reportReceivedSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const { commentId, debateId, groupId, category, note } = request.body;
      // Quem escreveu (ou criou) o que se denuncia; nunca o próprio.
      let ownerId: string | null;
      let path: string;
      if (commentId) {
        path = 'body.commentId';
        const comment = await db.comment.findFirst({
          where: {
            id: commentId,
            status: 'visible',
            OR: [{ proposal: publicProposal }, { debate: { status: 'visible' } }],
          },
          select: { authorId: true },
        });
        if (!comment) throw new ApiHttpError('NOT_FOUND');
        ownerId = comment.authorId;
      } else if (debateId) {
        path = 'body.debateId';
        const debate = await db.debate.findFirst({
          where: { id: debateId, status: 'visible' },
          select: { authorId: true },
        });
        if (!debate) throw new ApiHttpError('NOT_FOUND');
        ownerId = debate.authorId;
      } else {
        path = 'body.groupId';
        const group = await db.group.findFirst({
          where: { id: groupId ?? '', status: 'visible' },
          select: { creatorId: true },
        });
        if (!group) throw new ApiHttpError('NOT_FOUND');
        ownerId = group.creatorId;
      }
      if (ownerId === userId) throw new ApiHttpError('VALIDATION_ERROR', [{ path, issue: 'own' }]);
      // A primeira denúncia de cada pessoa conta; repetir não muda nada.
      const data = { reporterId: userId, category, note: note || null };
      if (commentId) {
        await db.report.upsert({
          where: { reporterId_commentId: { reporterId: userId, commentId } },
          create: { ...data, commentId },
          update: {},
        });
      } else if (debateId) {
        await db.report.upsert({
          where: { reporterId_debateId: { reporterId: userId, debateId } },
          create: { ...data, debateId },
          update: {},
        });
      } else if (groupId) {
        await db.report.upsert({
          where: { reporterId_groupId: { reporterId: userId, groupId } },
          create: { ...data, groupId },
          update: {},
        });
      }
      return reply.status(202).send({ status: 'received' as const });
    },
  );
};
