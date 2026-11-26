import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { pageSchema } from './content';

/**
 * Comentários e moderação (entrega 2.4, especificação §27). Texto simples, público, com o
 * nome de apresentação de quem escreve. Denúncias por categoria; quem denunciou nunca é
 * mostrado. Decisões de moderação são humanas e ficam na auditoria.
 */

export const COMMENT_STATUSES = ['visible', 'hidden', 'deleted'] as const;
export const commentStatusSchema = z.enum(COMMENT_STATUSES);
export type CommentStatus = z.infer<typeof commentStatusSchema>;

export const REPORT_CATEGORIES = [
  'spam',
  'harassment',
  'threat',
  'hate_speech',
  'misinformation',
  'illegal',
  'off_topic',
] as const;
export const reportCategorySchema = z.enum(REPORT_CATEGORIES);
export type ReportCategory = z.infer<typeof reportCategorySchema>;

export const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;

export const COMMENT_MAX = 2000;
const commentBodySchema = z.string().trim().min(1).max(COMMENT_MAX);

/** Num alvo: uma proposta ou um debate da Ágora (2.8), exatamente um. */
export const createCommentSchema = z
  .object({
    proposalId: idSchema.optional(),
    debateId: idSchema.optional(),
    /** Resposta a um comentário (só um nível). */
    parentId: idSchema.optional(),
    body: commentBodySchema,
  })
  .refine((v) => Boolean(v.proposalId) !== Boolean(v.debateId), {
    message: 'Uma proposta ou um debate.',
    path: ['proposalId'],
  });
export type CreateComment = z.infer<typeof createCommentSchema>;

/** Um comentário como o público o vê. Ocultado ou apagado: sem texto, fica o aviso. */
export const commentSchema = z.object({
  id: idSchema,
  parentId: idSchema.nullable(),
  status: commentStatusSchema,
  body: z.string().nullable(),
  /** null: conta eliminada. */
  author: z.object({ displayName: z.string().nullable() }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  /** Só com sessão: se é meu (para o poder apagar). */
  mine: z.boolean(),
});
export type Comment = z.infer<typeof commentSchema>;

export const commentThreadSchema = commentSchema.extend({ replies: z.array(commentSchema) });
export type CommentThread = z.infer<typeof commentThreadSchema>;
export const commentPageSchema = pageSchema(commentThreadSchema);
export const commentListQuerySchema = paginationQuerySchema;
export const commentTargetParamsSchema = z.object({ slug: slugSchema });

/** Denunciar um comentário, um debate ou um grupo (2.8): exatamente um. */
export const createReportSchema = z
  .object({
    commentId: idSchema.optional(),
    debateId: idSchema.optional(),
    groupId: idSchema.optional(),
    category: reportCategorySchema,
    note: z.string().trim().max(500).optional(),
  })
  .refine((v) => [v.commentId, v.debateId, v.groupId].filter(Boolean).length === 1, {
    message: 'Um comentário, um debate ou um grupo.',
    path: ['commentId'],
  });
export type CreateReport = z.infer<typeof createReportSchema>;
/** Resposta sempre igual (já tinha denunciado ou não). */
export const reportReceivedSchema = z.object({ status: z.literal('received') });

// ───────────────────────── Moderação (comment:moderate) ─────────────────────────

export const MODERATION_VIEWS = ['reported', 'hidden'] as const;
export const moderationQuerySchema = paginationQuerySchema.extend({
  view: z.enum(MODERATION_VIEWS).default('reported'),
});

export const moderationItemSchema = z.object({
  comment: z.object({
    id: idSchema,
    body: z.string(),
    status: commentStatusSchema,
    hiddenReason: reportCategorySchema.nullable(),
    createdAt: z.iso.datetime({ offset: true }),
    isDemo: z.boolean(),
    /** Para suspender a conta (quem tem user:manage). null: conta eliminada. */
    author: z
      .object({ id: idSchema, displayName: z.string().nullable(), status: z.string() })
      .nullable(),
    proposal: z.object({ slug: z.string(), title: z.string() }).nullable(),
    /** Debate da Ágora (2.8), quando o comentário é num debate. */
    debate: z.object({ slug: z.string(), title: z.string() }).nullable(),
  }),
  /** Denúncias abertas: contagem por categoria e notas (nunca quem denunciou). */
  reports: z.object({
    open: z.number().int(),
    categories: z.partialRecord(reportCategorySchema, z.number().int()),
    notes: z.array(z.string()),
  }),
});
export type ModerationItem = z.infer<typeof moderationItemSchema>;
export const moderationPageSchema = pageSchema(moderationItemSchema);

export const hideCommentSchema = z.object({ category: reportCategorySchema });

export const suspendUserSchema = z.object({ reason: z.string().trim().min(3).max(500) });
export const userParamsSchema = z.object({ userId: idSchema });
