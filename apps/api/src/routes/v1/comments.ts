import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  commentListQuerySchema,
  commentPageSchema,
  commentSchema,
  commentTargetParamsSchema,
  createCommentSchema,
  createReportSchema,
  idParamsSchema,
  PUBLIC_PROPOSAL_STATUSES,
  reportReceivedSchema,
  type Comment,
} from '@republica/validation';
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
 * Comentários (entrega 2.4): públicos nas propostas públicas, com respostas de um nível.
 * Comentar e denunciar exigem sessão (`comment:create`); a moderação é humana e fica na
 * auditoria (routes/v1/moderation.ts).
 */
export const commentRoutes: FastifyPluginAsyncZod<{ db: Database; notifier: Notifier }> = async (
  app,
  { db, notifier },
) => {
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
      const { limit, cursor } = request.query;
      let after: Prisma.CommentWhereInput = {};
      if (cursor) {
        const { publishedAt: at, id } = decodeCursor(cursor);
        after = { OR: [{ createdAt: { gt: at } }, { createdAt: at, id: { gt: id } }] };
      }
      const rows = await db.comment.findMany({
        where: { AND: [{ proposalId: proposal.id, parentId: null }, after] },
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
    },
  );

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
        summary: 'Comentar uma proposta pública (ou responder a um comentário)',
        body: createCommentSchema,
        response: { 201: commentSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const { proposalId, parentId, body } = request.body;
      const proposal = await db.proposal.findFirst({
        where: { ...publicProposal, id: proposalId },
        select: { id: true, slug: true, title: true },
      });
      if (!proposal) throw new ApiHttpError('NOT_FOUND');
      let parentAuthor: string | null = null;
      if (parentId) {
        const parent = await db.comment.findUnique({
          where: { id: parentId },
          select: { proposalId: true, parentId: true, status: true, authorId: true },
        });
        // Só se responde a um comentário visível da mesma proposta, e só um nível.
        if (
          !parent ||
          parent.proposalId !== proposalId ||
          parent.parentId !== null ||
          parent.status !== 'visible'
        ) {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.parentId', issue: 'invalid' }]);
        }
        parentAuthor = parent.authorId;
      }
      const row = await db.comment.create({
        data: { proposalId, parentId: parentId ?? null, authorId: userId, body },
        select,
      });
      // Quem escreveu o comentário original fica a saber (nunca quem responde a si próprio).
      if (parentAuthor && parentAuthor !== userId) {
        await notifier.notify([
          {
            userId: parentAuthor,
            type: 'comment.reply',
            data: {
              proposalSlug: proposal.slug,
              proposalTitle: proposal.title,
              actorName: row.author?.profile?.displayName ?? null,
            },
          },
        ]);
      }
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
        summary: 'Denunciar um comentário (uma vez por comentário; resposta sempre igual)',
        body: createReportSchema,
        response: { 202: reportReceivedSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const { commentId, category, note } = request.body;
      const comment = await db.comment.findFirst({
        where: { id: commentId, status: 'visible', proposal: publicProposal },
        select: { authorId: true },
      });
      if (!comment) throw new ApiHttpError('NOT_FOUND');
      if (comment.authorId === userId) {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.commentId', issue: 'own' }]);
      }
      // A primeira denúncia de cada pessoa conta; repetir não muda nada.
      await db.report.upsert({
        where: { reporterId_commentId: { reporterId: userId, commentId } },
        create: { reporterId: userId, commentId, category, note: note || null },
        update: {},
      });
      return reply.status(202).send({ status: 'received' as const });
    },
  );
};
