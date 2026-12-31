import type { Database } from '@republica/database';
import {
  apiErrorSchema,
  DEFAULT_LOCALE,
  documentDetailSchema,
  documentListQuerySchema,
  documentSummarySchema,
  localeQuerySchema,
  pageSchema,
  platformStatsSchema,
  postDetailSchema,
  postListQuerySchema,
  postSummarySchema,
  proposalDetailSchema,
  proposalListQuerySchema,
  proposalSummarySchema,
  publicDocumentFileParamsSchema,
  slugParamsSchema,
  territorySchema,
} from '@republica/validation';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { FILE_LINK_TTL_SECONDS, type FileStore } from '../../storage/file-store.ts';
import { afterCursor, paginate } from '../../lib/cursor.ts';
import { TRANSLATED_FIELDS, translateItems, translateOne } from '../../translation/apply.ts';
import type { TranslationService } from '../../translation/service.ts';
import { ApiHttpError } from '../../lib/errors.ts';
import { contentVisibleTo } from '../../lib/participation.ts';
import {
  documentDetailSelect,
  documentSummarySelect,
  newestFirst,
  postDetailSelect,
  postSummarySelect,
  proposalDetailSelect,
  proposalSummarySelect,
  publicProposalWhere,
  publicPublishedWhere,
  publishedWhere,
  toDocumentDetail,
  toDocumentSummary,
  toPostDetail,
  toPostSummary,
  toProposalDetail,
  toProposalSummary,
  ofOrganization,
} from './mappers.ts';

const errors = { 400: apiErrorSchema, 404: apiErrorSchema, 429: apiErrorSchema };

/** Leitura pública de propostas, notícias e documentos (Fase 1). */
export const contentRoutes: FastifyPluginAsyncZod<{
  db: Database;
  translation: TranslationService;
  fileStore: FileStore | null;
}> = async (app, { db, translation, fileStore }) => {
  // ── Território (ilhas e concelhos) ──
  app.get(
    '/territory',
    {
      config: { access: 'public' },
      schema: {
        tags: ['território'],
        summary: 'Ilhas e concelhos de Cabo Verde',
        response: { 200: territorySchema, ...errors },
      },
    },
    async (_request, reply) => {
      const regions = await db.region.findMany({
        orderBy: { sortOrder: 'asc' },
        select: {
          slug: true,
          name: true,
          municipalities: { orderBy: { name: 'asc' }, select: { slug: true, name: true } },
        },
      });
      reply.header('cache-control', 'public, max-age=3600');
      return { regions };
    },
  );

  // ── Estatísticas (contagens reais, por idioma) ──
  app.get(
    '/stats',
    {
      config: { access: 'public' },
      schema: {
        tags: ['sistema'],
        summary: 'Contagens públicas da plataforma',
        querystring: localeQuerySchema,
        response: { 200: platformStatsSchema, ...errors },
      },
    },
    async ({ query }) => {
      const locale = query.locale ?? DEFAULT_LOCALE;
      const [proposals, documents, news, municipalities] = await Promise.all([
        db.proposal.count({ where: publicProposalWhere(locale) }),
        db.document.count({ where: publicPublishedWhere(locale) }),
        db.post.count({ where: { ...publicPublishedWhere(locale), type: 'news' } }),
        db.municipality.count(),
      ]);
      return { proposals, documents, news, municipalities };
    },
  );

  // ── Propostas ──
  app.get(
    '/proposals',
    {
      config: { access: 'public' },
      schema: {
        tags: ['propostas'],
        summary: 'Lista propostas públicas (mais recentes primeiro)',
        querystring: proposalListQuerySchema,
        response: { 200: pageSchema(proposalSummarySchema), ...errors },
      },
    },
    async ({ query }) => {
      // Construir (e validar o cursor) antes de tocar na BD.
      const where = {
        ...publicProposalWhere(query.locale ?? DEFAULT_LOCALE),
        ...(query.status && { status: query.status }),
        ...(query.sector && { sector: query.sector }),
        ...(query.priority && { priority: query.priority }),
        ...(query.municipality && { municipality: { slug: query.municipality } }),
        ...ofOrganization(query.organization),
        ...afterCursor(query.cursor),
      };
      const rows = await db.proposal.findMany({
        where,
        select: proposalSummarySelect,
        orderBy: [...newestFirst],
        take: query.limit + 1,
      });
      const { page, nextCursor } = paginate(rows, query.limit);
      const data = await translateItems(
        translation,
        page.map(toProposalSummary),
        TRANSLATED_FIELDS.proposalSummary,
        query.translate,
      );
      return { data, nextCursor };
    },
  );

  app.get(
    '/proposals/:slug',
    {
      config: { access: 'public' },
      schema: {
        tags: ['propostas'],
        summary: 'Detalhe de uma proposta pública',
        params: slugParamsSchema,
        querystring: localeQuerySchema,
        response: { 200: proposalDetailSchema, ...errors },
      },
    },
    async ({ params, query }) => {
      const proposal = await db.proposal.findFirst({
        where: { ...publicProposalWhere(query.locale ?? DEFAULT_LOCALE), slug: params.slug },
        select: proposalDetailSelect,
      });
      if (!proposal) throw new ApiHttpError('NOT_FOUND');
      return translateOne(
        translation,
        toProposalDetail(proposal),
        TRANSLATED_FIELDS.proposalDetail,
        query.translate,
      );
    },
  );

  /**
   * Quem vê as notícias e os documentos (3B.8d): sem sessão, só os públicos (e em cache); com
   * sessão, também os internos das organizações de quem pede (nunca em cache partilhada).
   */
  async function visibleFor(request: FastifyRequest, reply: FastifyReply) {
    const principal = request.principal ?? null;
    reply.header('cache-control', principal ? 'private, no-store' : 'public, max-age=60');
    reply.header('vary', 'Authorization');
    return contentVisibleTo(db, principal);
  }

  // ── Notícias e artigos ──
  app.get(
    '/posts',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['media'],
        summary: 'Lista notícias e artigos publicados',
        querystring: postListQuerySchema,
        response: { 200: pageSchema(postSummarySchema), ...errors },
      },
    },
    async (request, reply) => {
      const { query } = request;
      const where = {
        ...publishedWhere(query.locale ?? DEFAULT_LOCALE),
        ...(await visibleFor(request, reply)),
        ...(query.type && { type: query.type }),
        ...(query.category && { category: query.category }),
        ...ofOrganization(query.organization),
        ...afterCursor(query.cursor),
      };
      const rows = await db.post.findMany({
        where,
        select: postSummarySelect,
        orderBy: [...newestFirst],
        take: query.limit + 1,
      });
      const { page, nextCursor } = paginate(rows, query.limit);
      const data = await translateItems(
        translation,
        page.map(toPostSummary),
        TRANSLATED_FIELDS.postSummary,
        query.translate,
      );
      return { data, nextCursor };
    },
  );

  app.get(
    '/posts/:slug',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['media'],
        summary: 'Detalhe de uma notícia ou artigo',
        params: slugParamsSchema,
        querystring: localeQuerySchema,
        response: { 200: postDetailSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { params, query } = request;
      const post = await db.post.findFirst({
        where: {
          ...publishedWhere(query.locale ?? DEFAULT_LOCALE),
          ...(await visibleFor(request, reply)),
          slug: params.slug,
        },
        select: postDetailSelect,
      });
      if (!post) throw new ApiHttpError('NOT_FOUND');
      return translateOne(
        translation,
        toPostDetail(post),
        TRANSLATED_FIELDS.postDetail,
        query.translate,
      );
    },
  );

  // ── Documentos ──
  app.get(
    '/documents',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['documentos'],
        summary: 'Lista documentos publicados',
        querystring: documentListQuerySchema,
        response: { 200: pageSchema(documentSummarySchema), ...errors },
      },
    },
    async (request, reply) => {
      const { query } = request;
      const where = {
        ...publishedWhere(query.locale ?? DEFAULT_LOCALE),
        ...(await visibleFor(request, reply)),
        ...(query.category && { category: query.category }),
        ...(query.tag && { tags: { has: query.tag } }),
        ...ofOrganization(query.organization),
        ...afterCursor(query.cursor),
      };
      const rows = await db.document.findMany({
        where,
        select: documentSummarySelect,
        orderBy: [...newestFirst],
        take: query.limit + 1,
      });
      const { page, nextCursor } = paginate(rows, query.limit);
      const data = await translateItems(
        translation,
        page.map(toDocumentSummary),
        TRANSLATED_FIELDS.documentSummary,
        query.translate,
      );
      return { data, nextCursor };
    },
  );

  app.get(
    '/documents/:slug',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['documentos'],
        summary: 'Detalhe de um documento, com histórico de versões',
        params: slugParamsSchema,
        querystring: localeQuerySchema,
        response: { 200: documentDetailSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { params, query } = request;
      const document = await db.document.findFirst({
        where: {
          ...publishedWhere(query.locale ?? DEFAULT_LOCALE),
          ...(await visibleFor(request, reply)),
          slug: params.slug,
        },
        select: documentDetailSelect,
      });
      if (!document) throw new ApiHttpError('NOT_FOUND');
      return translateOne(
        translation,
        toDocumentDetail(document),
        TRANSLATED_FIELDS.documentDetail,
        query.translate,
      );
    },
  );

  // ── Ficheiro de um documento publicado (ligação temporária) ──
  app.get(
    '/documents/:slug/versions/:version/file',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['documentos'],
        summary: 'Descarregar o PDF de uma versão de um documento publicado (redireciona)',
        params: publicDocumentFileParamsSchema,
        querystring: localeQuerySchema,
        response: { 302: z.null(), ...errors, 503: apiErrorSchema },
      },
    },
    async (request, reply) => {
      const { params, query } = request;
      if (!fileStore) throw new ApiHttpError('SERVICE_UNAVAILABLE');
      // Só documentos que quem pede vê (3B.8d); versões antigas também (histórico).
      const version = await db.documentVersion.findFirst({
        where: {
          version: params.version,
          fileKey: { not: null },
          document: {
            ...publishedWhere(query.locale ?? DEFAULT_LOCALE),
            ...(await visibleFor(request, reply)),
            slug: params.slug,
          },
        },
        select: { fileKey: true },
      });
      if (!version?.fileKey) throw new ApiHttpError('NOT_FOUND');
      const url = await fileStore.signedDownloadUrl(
        version.fileKey,
        `${params.slug}-v${params.version}.pdf`,
        FILE_LINK_TTL_SECONDS,
      );
      // A ligação assinada expira: nunca em cache.
      reply.header('cache-control', 'no-store');
      return reply.redirect(url, 302);
    },
  );
};
