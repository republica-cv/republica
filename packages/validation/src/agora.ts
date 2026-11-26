import { z } from 'zod';
import { commentStatusSchema, reportCategorySchema } from './comments';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { pageSchema } from './content';

/**
 * Ágora (entrega 2.8): debates, grupos e seguir. Espaço o mais livre e acessível possível
 * (decisão do fundador): qualquer conta abre debates (com limite por dia), qualquer membro
 * cria grupos de qualquer tema e qualquer conta entra e sai. Texto simples; denúncia e
 * moderação humana a posteriori, com a mesma auditoria dos comentários.
 */

export const DEBATE_TITLE_MAX = 200;
export const DEBATE_BODY_MAX = 10000;
export const GROUP_NAME_MAX = 100;
export const GROUP_DESCRIPTION_MAX = 1000;
/** Resumo do debate nas listas (o texto completo fica no detalhe). */
export const DEBATE_EXCERPT_MAX = 280;

const isoDateTime = z.iso.datetime({ offset: true });
const authorSchema = z.object({ displayName: z.string().nullable() }).nullable();

// ───────────────────────── Grupos ─────────────────────────

export const GROUP_ROLES = ['owner', 'member'] as const;
export const groupRoleSchema = z.enum(GROUP_ROLES);
export type GroupRole = z.infer<typeof groupRoleSchema>;

export const groupSchema = z.object({
  id: idSchema,
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  /** null: conta eliminada. */
  creator: authorSchema,
  memberCount: z.number().int().min(0),
  debateCount: z.number().int().min(0),
  createdAt: isoDateTime,
  isDemo: z.boolean(),
  /** Só com sessão: se faço parte (e com que papel). */
  me: z.object({ member: z.boolean(), role: groupRoleSchema.nullable() }).nullable(),
});
export type Group = z.infer<typeof groupSchema>;
export const groupPageSchema = pageSchema(groupSchema);
export const groupListQuerySchema = paginationQuerySchema;

export const groupCreateSchema = z.object({
  name: z.string().trim().min(3).max(GROUP_NAME_MAX),
  description: z.string().trim().min(1).max(GROUP_DESCRIPTION_MAX),
});
export type GroupCreate = z.infer<typeof groupCreateSchema>;
export const groupParamsSchema = z.object({ slug: slugSchema });

// ───────────────────────── Debates ─────────────────────────

export const DEBATE_SORTS = ['active', 'recent'] as const;

export const debateSummarySchema = z.object({
  id: idSchema,
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  author: authorSchema,
  group: z.object({ slug: z.string(), name: z.string() }).nullable(),
  createdAt: isoDateTime,
  lastActivityAt: isoDateTime,
  commentCount: z.number().int().min(0),
  supportCount: z.number().int().min(0),
  isDemo: z.boolean(),
});
export type DebateSummary = z.infer<typeof debateSummarySchema>;

/** Detalhe. Ocultado ou apagado: sem texto, fica o aviso (a ligação não se perde). */
export const debateSchema = debateSummarySchema.extend({
  status: commentStatusSchema,
  body: z.string().nullable(),
  hiddenReason: reportCategorySchema.nullable(),
  followerCount: z.number().int().min(0),
  /** Só com sessão. */
  me: z.object({ endorsed: z.boolean(), following: z.boolean(), mine: z.boolean() }).nullable(),
});
export type Debate = z.infer<typeof debateSchema>;

export const debatePageSchema = pageSchema(debateSummarySchema);
export const debateListQuerySchema = paginationQuerySchema.extend({
  /** `active`: com atividade mais recente primeiro; `recent`: os mais novos. */
  sort: z.enum(DEBATE_SORTS).default('active'),
  /** Só os deste grupo. */
  group: slugSchema.optional(),
});
export type DebateListQuery = z.infer<typeof debateListQuerySchema>;
export const debateParamsSchema = z.object({ slug: slugSchema });

export const debateCreateSchema = z.object({
  title: z.string().trim().min(3).max(DEBATE_TITLE_MAX),
  body: z.string().trim().min(1).max(DEBATE_BODY_MAX),
  /** Num grupo de que faço parte (opcional). */
  groupId: idSchema.optional(),
});
export type DebateCreate = z.infer<typeof debateCreateSchema>;

/** Seguir: só eu vejo se sigo; a contagem é pública. */
export const followStateSchema = z.object({
  following: z.boolean(),
  followerCount: z.number().int().min(0),
});
export type FollowState = z.infer<typeof followStateSchema>;

// ───────────────────────── Moderação (comment:moderate) ─────────────────────────

/** Denúncias abertas: contagem por categoria e notas (nunca quem denunciou). */
export const reportSummarySchema = z.object({
  open: z.number().int(),
  categories: z.partialRecord(reportCategorySchema, z.number().int()),
  notes: z.array(z.string()),
});

const moderatedAuthorSchema = z
  .object({ id: idSchema, displayName: z.string().nullable(), status: z.string() })
  .nullable();

export const debateModerationItemSchema = z.object({
  debate: z.object({
    id: idSchema,
    slug: z.string(),
    title: z.string(),
    body: z.string(),
    status: commentStatusSchema,
    hiddenReason: reportCategorySchema.nullable(),
    createdAt: isoDateTime,
    isDemo: z.boolean(),
    author: moderatedAuthorSchema,
  }),
  reports: reportSummarySchema,
});
export type DebateModerationItem = z.infer<typeof debateModerationItemSchema>;
export const debateModerationPageSchema = pageSchema(debateModerationItemSchema);

export const groupModerationItemSchema = z.object({
  group: z.object({
    id: idSchema,
    slug: z.string(),
    name: z.string(),
    description: z.string(),
    status: commentStatusSchema,
    hiddenReason: reportCategorySchema.nullable(),
    createdAt: isoDateTime,
    isDemo: z.boolean(),
    creator: moderatedAuthorSchema,
  }),
  reports: reportSummarySchema,
});
export type GroupModerationItem = z.infer<typeof groupModerationItemSchema>;
export const groupModerationPageSchema = pageSchema(groupModerationItemSchema);
