import { z } from 'zod';
import {
  idSchema,
  localeSchema,
  machineLocaleSchema,
  machineTranslationSchema,
  paginationQuerySchema,
  slugSchema,
} from './common';
import { pollAudienceSchema, pollVisibilitySchema } from './audience';
import { proposalStatusSchema } from './proposal';

/** Estados editoriais de notícias e documentos (enum `content_status` na BD). */
export const CONTENT_STATUSES = ['draft', 'in_review', 'published', 'archived'] as const;
export const contentStatusSchema = z.enum(CONTENT_STATUSES);
export type ContentStatus = z.infer<typeof contentStatusSchema>;

export const POST_TYPES = ['news', 'article'] as const;
export const postTypeSchema = z.enum(POST_TYPES);
export type PostType = z.infer<typeof postTypeSchema>;

export const DOCUMENT_CATEGORIES = [
  'manifesto',
  'statutes',
  'program',
  'proposal',
  'report',
  'study',
  'legislation',
  'speech',
  'electoral',
  'transparency',
] as const;
export const documentCategorySchema = z.enum(DOCUMENT_CATEGORIES);
export type DocumentCategory = z.infer<typeof documentCategorySchema>;

/** Setores de proposta (chaves de `proposals.sector.*` em @republica/localization). */
export const PROPOSAL_SECTORS = [
  'economia',
  'educacao',
  'saude',
  'energia',
  'ambiente',
  'agricultura',
  'turismo',
  'justica',
  'juventude',
  'tecnologia',
  'territorio',
  'diaspora',
] as const;
export type ProposalSector = (typeof PROPOSAL_SECTORS)[number];

export const PROPOSAL_PRIORITIES = ['low', 'medium', 'high'] as const;
export const proposalPrioritySchema = z.enum(PROPOSAL_PRIORITIES);
export type ProposalPriority = z.infer<typeof proposalPrioritySchema>;

/** Estados de proposta visíveis ao público. Rascunhos e propostas em revisão nunca saem da API pública. */
export const PUBLIC_PROPOSAL_STATUSES = [
  'public',
  'in_consultation',
  'approved',
  'implementation',
  'completed',
  'archived',
] as const satisfies readonly z.infer<typeof proposalStatusSchema>[];
export const publicProposalStatusSchema = z.enum(PUBLIC_PROPOSAL_STATUSES);

const isoDateTime = z.iso.datetime({ offset: true });
/** Valores monetários como string decimal (nunca float), ex.: "25000000.00". */
const moneySchema = z.string().regex(/^-?\d+(\.\d{1,2})?$/);

// ───────────────────────── Elementos comuns ─────────────────────────

export const sourceSchema = z.object({
  title: z.string(),
  url: z.url().optional(),
  publishedAt: z.string().optional(),
});
export type Source = z.infer<typeof sourceSchema>;

export const indicatorTargetSchema = z.object({
  name: z.string(),
  target: z.number().optional(),
  unit: z.string().optional(),
});

export const municipalityRefSchema = z.object({ id: idSchema, slug: z.string(), name: z.string() });
export const authorRefSchema = z.object({ displayName: z.string().nullable() });
/** A organização dona do conteúdo (3B.8c): a página dele é na página dela. */
export const contentOwnerSchema = z.object({ slug: z.string(), name: z.string() });
export type ContentOwner = z.infer<typeof contentOwnerSchema>;

/** Resposta paginada por cursor (docs/api.md). */
export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), nextCursor: z.string().nullable() });
}

// ───────────────────────── Propostas ─────────────────────────

export const proposalSummarySchema = z.object({
  id: idSchema,
  slug: slugSchema,
  locale: localeSchema,
  title: z.string(),
  summary: z.string(),
  sector: z.string(),
  priority: proposalPrioritySchema,
  status: proposalStatusSchema,
  municipality: municipalityRefSchema.nullable(),
  estimatedCost: moneySchema.nullable(),
  currency: z.string().length(3),
  timelineMonths: z.number().int().nullable(),
  publishedAt: isoDateTime.nullable(),
  isDemo: z.boolean(),
  /** Número de apoios (nível 1 de voto). Só a contagem é pública. */
  supportCount: z.number().int().nonnegative(),
  organization: contentOwnerSchema,
  /** Presente quando o texto foi traduzido automaticamente (parâmetro `translate`). */
  machineTranslation: machineTranslationSchema.optional(),
});
export type ProposalSummary = z.infer<typeof proposalSummarySchema>;

export const proposalDetailSchema = proposalSummarySchema.extend({
  problem: z.string(),
  diagnosis: z.string(),
  objective: z.string(),
  solution: z.string(),
  beneficiaries: z.string(),
  fundingSource: z.string().nullable(),
  indicators: z.array(indicatorTargetSchema),
  sources: z.array(sourceSchema),
  version: z.number().int(),
  updatedAt: isoDateTime,
  author: authorRefSchema,
});
export type ProposalDetail = z.infer<typeof proposalDetailSchema>;

export const proposalListQuerySchema = paginationQuerySchema.extend({
  status: publicProposalStatusSchema.optional(),
  sector: z.string().max(60).optional(),
  municipality: slugSchema.optional(),
  priority: proposalPrioritySchema.optional(),
  /** Só as de uma organização (slug). */
  organization: slugSchema.optional(),
  locale: localeSchema.optional(),
  translate: machineLocaleSchema.optional(),
});
export type ProposalListQuery = z.infer<typeof proposalListQuerySchema>;

// ───────────────────────── Notícias e artigos ─────────────────────────

export const postSummarySchema = z.object({
  id: idSchema,
  slug: slugSchema,
  locale: localeSchema,
  type: postTypeSchema,
  title: z.string(),
  excerpt: z.string(),
  category: z.string(),
  coverImageAlt: z.string().nullable(),
  publishedAt: isoDateTime.nullable(),
  isDemo: z.boolean(),
  organization: contentOwnerSchema,
  /** Quem vê (3B.8d): público, ou interno para `audience` (os filiados, com ou sem os simpatizantes). */
  visibility: pollVisibilitySchema,
  audience: pollAudienceSchema,
  /** Presente quando o texto foi traduzido automaticamente (parâmetro `translate`). */
  machineTranslation: machineTranslationSchema.optional(),
});
export type PostSummary = z.infer<typeof postSummarySchema>;

export const postDetailSchema = postSummarySchema.extend({
  body: z.string(),
  updatedAt: isoDateTime,
  author: authorRefSchema,
});
export type PostDetail = z.infer<typeof postDetailSchema>;

export const postListQuerySchema = paginationQuerySchema.extend({
  type: postTypeSchema.optional(),
  category: z.string().max(60).optional(),
  /** Só as de uma organização (slug). */
  organization: slugSchema.optional(),
  locale: localeSchema.optional(),
  translate: machineLocaleSchema.optional(),
});
export type PostListQuery = z.infer<typeof postListQuerySchema>;

// ───────────────────────── Documentos ─────────────────────────

export const documentSummarySchema = z.object({
  id: idSchema,
  slug: slugSchema,
  locale: localeSchema,
  title: z.string(),
  description: z.string(),
  category: documentCategorySchema,
  tags: z.array(z.string()),
  currentVersion: z.number().int(),
  publishedAt: isoDateTime.nullable(),
  isDemo: z.boolean(),
  organization: contentOwnerSchema,
  /** Quem vê (3B.8d), como nas notícias. */
  visibility: pollVisibilitySchema,
  audience: pollAudienceSchema,
  /** Presente quando o texto foi traduzido automaticamente (parâmetro `translate`). */
  machineTranslation: machineTranslationSchema.optional(),
});
export type DocumentSummary = z.infer<typeof documentSummarySchema>;

export const documentVersionSchema = z.object({
  version: z.number().int(),
  changeNote: z.string().nullable(),
  hasFile: z.boolean(),
  mimeType: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
  createdAt: isoDateTime,
});

export const documentDetailSchema = documentSummarySchema.extend({
  updatedAt: isoDateTime,
  author: authorRefSchema,
  versions: z.array(documentVersionSchema),
});
export type DocumentDetail = z.infer<typeof documentDetailSchema>;

export const documentListQuerySchema = paginationQuerySchema.extend({
  category: documentCategorySchema.optional(),
  tag: z.string().max(60).optional(),
  /** Só os de uma organização (slug). */
  organization: slugSchema.optional(),
  locale: localeSchema.optional(),
  translate: machineLocaleSchema.optional(),
});
export type DocumentListQuery = z.infer<typeof documentListQuerySchema>;

/** Parâmetros de detalhe por slug (`/proposals/:slug?locale=pt-PT`). */
export const slugParamsSchema = z.object({ slug: slugSchema });
export const localeQuerySchema = z.object({
  locale: localeSchema.optional(),
  translate: machineLocaleSchema.optional(),
});

// ───────────────────────── Estatísticas públicas ─────────────────────────

/** Contagens reais da plataforma (nunca números inventados: especificação §56). */
export const platformStatsSchema = z.object({
  proposals: z.number().int(),
  documents: z.number().int(),
  news: z.number().int(),
  municipalities: z.number().int(),
});
export type PlatformStats = z.infer<typeof platformStatsSchema>;

// ───────────────────────── Território ─────────────────────────

/** Ilhas e concelhos de Cabo Verde (filtros e páginas de território). */
export const territorySchema = z.object({
  regions: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      municipalities: z.array(z.object({ slug: z.string(), name: z.string() })),
    }),
  ),
});
export type Territory = z.infer<typeof territorySchema>;
