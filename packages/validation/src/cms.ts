import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema, visibilitySchema } from './common';
import {
  CONTENT_STATUSES,
  contentStatusSchema,
  documentCategorySchema,
  documentDetailSchema,
  documentSummarySchema,
  indicatorTargetSchema,
  postDetailSchema,
  postSummarySchema,
  postTypeSchema,
  PROPOSAL_SECTORS,
  proposalDetailSchema,
  proposalPrioritySchema,
  proposalSummarySchema,
  type ContentStatus,
} from './content';
import { pollAudienceSchema } from './audience';
import { proposalStatusSchema } from './proposal';

/**
 * Contratos do CMS (/api/v1/cms): criar, editar e mudar o estado de propostas,
 * notícias e documentos. Edição com controlo de concorrência: o cliente envia a
 * `version` que leu; se entretanto mudou, a API responde CONFLICT.
 */

const isoDateTime = z.iso.datetime({ offset: true });
const moneySchema = z.string().regex(/^\d{1,14}(\.\d{1,2})?$/);
/** Texto longo editorial (rascunhos podem estar vazios; a publicação exige-o preenchido). */
const longText = z.string().trim().max(20_000);
/** Só ligações web nas fontes (nunca javascript:, data:, ...). */
const webUrl = z.url({ protocol: /^https?$/ }).max(2000);

/** Idiomas em que a equipa escreve conteúdo (tradução nossa; os automáticos nunca se editam). */
export const CONTENT_LOCALES = ['pt-PT', 'en', 'kea'] as const;
export const contentLocaleSchema = z.enum(CONTENT_LOCALES);
export const proposalSectorSchema = z.enum(PROPOSAL_SECTORS);

export const cmsSourceSchema = z.object({
  title: z.string().trim().min(2).max(300),
  url: webUrl.optional(),
  publishedAt: z.string().trim().max(40).optional(),
});

/** Versão lida pelo cliente (concorrência otimista) e nota de alteração opcional. */
const versioned = {
  version: z.number().int().min(1),
  changeNote: z.string().trim().max(500).optional(),
};

// ───────────────────────── Propostas ─────────────────────────

const proposalFields = {
  title: z.string().trim().min(3).max(200),
  summary: z.string().trim().max(600),
  problem: longText,
  diagnosis: longText,
  objective: longText,
  solution: longText,
  beneficiaries: longText,
  sector: proposalSectorSchema,
  priority: proposalPrioritySchema,
  /** Slug do concelho; null = âmbito nacional. */
  municipality: slugSchema.nullable(),
  estimatedCost: moneySchema.nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  fundingSource: z.string().trim().max(500).nullable(),
  timelineMonths: z.number().int().min(1).max(600).nullable(),
  indicators: z
    .array(indicatorTargetSchema.extend({ name: z.string().trim().min(2).max(200) }))
    .max(20),
  sources: z.array(cmsSourceSchema).max(50),
};

export const proposalCreateSchema = z.object({
  ...proposalFields,
  summary: proposalFields.summary.default(''),
  problem: longText.default(''),
  diagnosis: longText.default(''),
  objective: longText.default(''),
  solution: longText.default(''),
  beneficiaries: longText.default(''),
  priority: proposalPrioritySchema.default('medium'),
  municipality: proposalFields.municipality.default(null),
  estimatedCost: proposalFields.estimatedCost.default(null),
  currency: proposalFields.currency.default('CVE'),
  fundingSource: proposalFields.fundingSource.default(null),
  timelineMonths: proposalFields.timelineMonths.default(null),
  indicators: proposalFields.indicators.default([]),
  sources: proposalFields.sources.default([]),
  locale: contentLocaleSchema.default('pt-PT'),
  /** Opcional: gerado a partir do título. */
  slug: slugSchema.optional(),
});
export type ProposalCreate = z.infer<typeof proposalCreateSchema>;

export const proposalUpdateSchema = z
  .object({ ...proposalFields, slug: slugSchema })
  .partial()
  .extend(versioned);
export type ProposalUpdate = z.infer<typeof proposalUpdateSchema>;

export const proposalTransitionSchema = z.object({
  to: proposalStatusSchema,
  version: versioned.version,
});

export const cmsProposalSummarySchema = proposalSummarySchema.extend({
  version: z.number().int(),
  updatedAt: isoDateTime,
});
export const cmsProposalSchema = proposalDetailSchema.extend({
  visibility: visibilitySchema,
  createdAt: isoDateTime,
});
export type CmsProposal = z.infer<typeof cmsProposalSchema>;

export const cmsProposalListQuerySchema = paginationQuerySchema.extend({
  status: proposalStatusSchema.optional(),
  /** Só os meus (autor). Quem não pode ver rascunhos alheios vê sempre só os seus. */
  mine: z.stringbool().optional(),
  locale: contentLocaleSchema.optional(),
});

// ───────────────────────── Notícias e artigos ─────────────────────────

/** Estados editoriais: rascunho → revisão → publicado → arquivado → rascunho. */
export const CONTENT_TRANSITIONS: Readonly<Record<ContentStatus, readonly ContentStatus[]>> = {
  draft: ['in_review', 'archived'],
  in_review: ['draft', 'published', 'archived'],
  published: ['archived'],
  archived: ['draft'],
};
export function canTransitionContent(from: ContentStatus, to: ContentStatus): boolean {
  return CONTENT_TRANSITIONS[from].includes(to);
}
export { CONTENT_STATUSES };

const postFields = {
  type: postTypeSchema,
  title: z.string().trim().min(3).max(200),
  excerpt: z.string().trim().max(400),
  /** Markdown; HTML embutido nunca é interpretado na web. */
  body: z.string().max(100_000),
  category: proposalSectorSchema,
  coverImageAlt: z.string().trim().max(300).nullable(),
  /**
   * Quem vê (3B.8d): `everyone` (público) ou só os filiados (`members`), ou os filiados e os
   * simpatizantes (`supporters`) da organização (internos). A visibilidade segue daqui.
   */
  audience: pollAudienceSchema,
};

export const postCreateSchema = z.object({
  ...postFields,
  type: postTypeSchema.default('news'),
  excerpt: postFields.excerpt.default(''),
  body: postFields.body.default(''),
  coverImageAlt: postFields.coverImageAlt.default(null),
  audience: postFields.audience.default('everyone'),
  locale: contentLocaleSchema.default('pt-PT'),
  slug: slugSchema.optional(),
});
export type PostCreate = z.infer<typeof postCreateSchema>;

export const postUpdateSchema = z
  .object({ ...postFields, slug: slugSchema })
  .partial()
  .extend(versioned);
export type PostUpdate = z.infer<typeof postUpdateSchema>;

export const contentTransitionSchema = z.object({
  to: contentStatusSchema,
  version: versioned.version,
});

export const cmsPostSummarySchema = postSummarySchema.extend({
  status: contentStatusSchema,
  version: z.number().int(),
  updatedAt: isoDateTime,
});
export const cmsPostSchema = postDetailSchema.extend({
  status: contentStatusSchema,
  version: z.number().int(),
  createdAt: isoDateTime,
});
export type CmsPost = z.infer<typeof cmsPostSchema>;

export const cmsContentListQuerySchema = paginationQuerySchema.extend({
  status: contentStatusSchema.optional(),
  mine: z.stringbool().optional(),
  locale: contentLocaleSchema.optional(),
});

// ───────────────────────── Documentos ─────────────────────────

const tag = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(40)
  .regex(/^[\p{L}\p{N} -]+$/u);

const documentFields = {
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(1000),
  category: documentCategorySchema,
  tags: z.array(tag).max(20),
  /** Quem vê (3B.8d), como nas notícias. */
  audience: pollAudienceSchema,
};

export const documentCreateSchema = z.object({
  ...documentFields,
  description: documentFields.description.default(''),
  tags: documentFields.tags.default([]),
  audience: documentFields.audience.default('everyone'),
  locale: contentLocaleSchema.default('pt-PT'),
  slug: slugSchema.optional(),
  changeNote: z.string().trim().max(500).optional(),
});
export type DocumentCreate = z.infer<typeof documentCreateSchema>;

export const documentUpdateSchema = z
  .object({ ...documentFields, slug: slugSchema })
  .partial()
  .extend(versioned);
export type DocumentUpdate = z.infer<typeof documentUpdateSchema>;

/** Nova versão do documento (o ficheiro é carregado numa entrega seguinte). */
export const documentNewVersionSchema = z.object({
  version: versioned.version,
  changeNote: z.string().trim().min(3).max(500),
});

export const cmsDocumentSummarySchema = documentSummarySchema.extend({
  status: contentStatusSchema,
  updatedAt: isoDateTime,
});
export const cmsDocumentSchema = documentDetailSchema.extend({
  status: contentStatusSchema,
  createdAt: isoDateTime,
});
export type CmsDocument = z.infer<typeof cmsDocumentSchema>;

export const cmsIdParamsSchema = z.object({ id: idSchema });

// ───────────────────────── Ficheiros dos documentos ─────────────────────────

/** Tipos aceites nos ficheiros de documentos (verificados pelo conteúdo, na API). */
export const DOCUMENT_FILE_TYPES = ['application/pdf'] as const;

export const documentVersionParamsSchema = z.object({
  id: idSchema,
  version: z.coerce.number().int().min(1).max(10_000),
});

export const publicDocumentFileParamsSchema = z.object({
  slug: slugSchema,
  version: z.coerce.number().int().min(1).max(10_000),
});

/** Ligação temporária (assinada) para descarregar um ficheiro privado. */
export const fileLinkSchema = z.object({
  url: z.url({ protocol: /^https?$/ }),
  expiresInSeconds: z.number().int().positive(),
});
export type FileLink = z.infer<typeof fileLinkSchema>;

/**
 * Carregamento direto (o ficheiro vai do navegador para o storage, sem passar pelo
 * servidor da web): 1) pedir autorização com o tamanho; 2) enviar com PUT para `url`,
 * com o `contentType` indicado e exatamente esse tamanho; 3) confirmar com o `uploadId`.
 */
export const documentUploadRequestSchema = z.object({
  sizeBytes: z.number().int().positive(),
});

export const documentUploadTicketSchema = z.object({
  /** Identificador opaco do envio (a chave interna do storage nunca sai da API). */
  uploadId: z.uuid(),
  url: z.url({ protocol: /^https?$/ }),
  contentType: z.enum(DOCUMENT_FILE_TYPES),
  expiresInSeconds: z.number().int().positive(),
});
export type DocumentUploadTicket = z.infer<typeof documentUploadTicketSchema>;

export const documentUploadCompleteSchema = z.object({ uploadId: z.uuid() });
