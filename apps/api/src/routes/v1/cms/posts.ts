import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  canTransitionContent,
  cmsContentListQuerySchema,
  cmsIdParamsSchema,
  cmsPostSchema,
  cmsPostSummarySchema,
  contentTransitionSchema,
  pageSchema,
  postCreateSchema,
  postUpdateSchema,
  type CmsPost,
  type ContentStatus,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { assertPublishable, createEditorialPolicy } from '../../../cms/policy.ts';
import { slugify, uniqueSlug } from '../../../cms/slug.ts';
import { afterCursorBy, paginateBy } from '../../../lib/cursor.ts';
import { ApiHttpError } from '../../../lib/errors.ts';
import { requirePrincipal } from '../../../plugins/access-policy.ts';
import { postDetailSelect, toPostDetail, toPostSummary } from '../mappers.ts';
import { audit, listWhere, sentFields } from './shared.ts';
import { contentSurfaces, withSlug, type ContentContext } from '../../../cms/owner.ts';
import { ensureWritable } from '../../../lib/participation.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
};

const policy = createEditorialPolicy({
  create: 'post:create',
  edit: 'post:edit',
  publish: 'post:publish',
  archive: 'post:publish',
});

const cmsSelect = {
  ...postDetailSelect,
  status: true,
  visibility: true,
  version: true,
  createdAt: true,
} as const satisfies Prisma.PostSelect;

const refSelect = {
  id: true,
  authorId: true,
  status: true,
  version: true,
  slug: true,
  locale: true,
  publishedAt: true,
  excerpt: true,
  body: true,
} as const satisfies Prisma.PostSelect;

/** Rascunho ↔ revisão: autor ou editor. Publicar e arquivar: `post:publish`. */
export function contentTransitionKind(from: ContentStatus, to: ContentStatus) {
  if (from === 'archived' || to === 'archived') return 'archive' as const;
  if (to === 'published') return 'publish' as const;
  return 'review' as const;
}

export const cmsPostRoutes: FastifyPluginAsyncZod<{ db: Database; isDemo: boolean }> = async (
  app,
  { db, isDemo },
) => {
  async function load(id: string): Promise<CmsPost> {
    const row = await db.post.findUniqueOrThrow({ where: { id }, select: cmsSelect });
    return {
      ...toPostDetail(row),
      status: row.status,
      visibility: row.visibility,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async function findRef(id: string, ctx: ContentContext) {
    const row = await db.post.findFirst({
      where: { id, deletedAt: null, organizationId: ctx.organizationId },
      select: refSelect,
    });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  const slugTaken = (locale: string, exceptId?: string) => async (slug: string) =>
    (await db.post.count({
      where: { slug, locale, ...(exceptId && { id: { not: exceptId } }) },
    })) > 0;

  /**
   * As mesmas rotas no painel de cada organização (`/console/organizations/:slug/cms/posts`)
   * e, até o conteúdo passar todo para lá (3B.8c-3), no CMS do painel da plataforma
   * (`/cms/posts`, o do Movimento Libertário). Cada pedido tem o seu contexto.
   */
  for (const surface of contentSurfaces(db, policy, 'post:create', 'posts')) {
    const { base, access } = surface;
    app.get(
      `${base}`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Notícias e artigos no CMS',
          querystring: cmsContentListQuerySchema,
          response: { 200: pageSchema(cmsPostSummarySchema), ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        const { query } = request;
        const rows = await db.post.findMany({
          where: {
            deletedAt: null,
            organizationId: ctx.organizationId,
            ...(query.status && { status: query.status }),
            ...(query.locale && { locale: query.locale }),
            AND: [
              listWhere(p, query.mine ? { kind: 'own' } : ctx.policy.listScope(p), null),
              afterCursorBy('updatedAt', query.cursor),
            ],
          },
          select: cmsSelect,
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: query.limit + 1,
        });
        const { page, nextCursor } = paginateBy(rows, query.limit, (r) => r.updatedAt);
        return {
          data: page.map((r) => ({
            ...toPostSummary(r),
            status: r.status,
            version: r.version,
            updatedAt: r.updatedAt.toISOString(),
          })),
          nextCursor,
        };
      },
    );

    app.get(
      `${base}/:id`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Notícia ou artigo no CMS (qualquer estado)',
          params: withSlug(cmsIdParamsSchema),
          response: { 200: cmsPostSchema, ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        const row = await findRef(request.params.id, ctx);
        ctx.policy.assertCanRead(p, row);
        return load(row.id);
      },
    );

    app.post(
      `${base}`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Criar notícia ou artigo (em rascunho)',
          body: postCreateSchema,
          response: { 201: cmsPostSchema, ...errors },
        },
      },
      async (request, reply) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        ctx.policy.assertCanCreate(p);
        const { slug: wanted, locale, ...fields } = request.body;
        const taken = slugTaken(locale);
        if (wanted && (await taken(wanted))) {
          throw new ApiHttpError('CONFLICT', [{ path: 'slug', issue: 'taken' }]);
        }
        const slug = wanted ?? (await uniqueSlug(slugify(fields.title), taken));
        const id = await db.$transaction(async (tx) => {
          const created = await tx.post.create({
            data: {
              ...fields,
              slug,
              locale,
              authorId: p.userId,
              organizationId: ctx.organizationId,
              status: 'draft',
              isDemo,
            },
            select: { id: true },
          });
          await audit(tx, request, p, 'post.create', 'post', created.id, null, { slug });
          return created.id;
        });
        return reply.status(201).send(await load(id));
      },
    );

    app.patch(
      `${base}/:id`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Editar notícia ou artigo (CONFLICT se a versão mudou entretanto)',
          params: withSlug(cmsIdParamsSchema),
          body: postUpdateSchema,
          response: { 200: cmsPostSchema, ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const row = await findRef(request.params.id, ctx);
        ctx.policy.assertCanEdit(p, row);
        const { version, changeNote, slug, ...fields } = request.body;
        if (version !== row.version) {
          throw new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);
        }
        const changes: Prisma.PostUncheckedUpdateManyInput = sentFields(fields);
        if (slug !== undefined && slug !== row.slug) {
          if (row.publishedAt) {
            throw new ApiHttpError('CONFLICT', [{ path: 'slug', issue: 'locked' }]);
          }
          if (await slugTaken(row.locale, row.id)(slug)) {
            throw new ApiHttpError('CONFLICT', [{ path: 'slug', issue: 'taken' }]);
          }
          changes.slug = slug;
        }
        const changed = Object.keys(changes);
        if (changed.length === 0) {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: '', issue: 'no_changes' }]);
        }
        await db.$transaction(async (tx) => {
          const updated = await tx.post.updateMany({
            where: { id: row.id, version },
            data: { ...changes, version: { increment: 1 } },
          });
          if (updated.count === 0) {
            throw new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);
          }
          await audit(
            tx,
            request,
            p,
            'post.update',
            'post',
            row.id,
            { version },
            {
              version: version + 1,
              fields: changed,
              ...(changeNote && { changeNote }),
            },
          );
        });
        return load(row.id);
      },
    );

    app.post(
      `${base}/:id/transition`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Mudar o estado (rever, publicar, arquivar)',
          params: withSlug(cmsIdParamsSchema),
          body: contentTransitionSchema,
          response: { 200: cmsPostSchema, ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const row = await findRef(request.params.id, ctx);
        const { to, version } = request.body;
        if (!canTransitionContent(row.status, to)) {
          throw new ApiHttpError('BAD_REQUEST', [
            { path: 'to', issue: `invalid_transition:${row.status}` },
          ]);
        }
        ctx.policy.assertCanTransition(p, row, contentTransitionKind(row.status, to));
        if (version !== row.version) {
          throw new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);
        }
        if (to === 'published') assertPublishable({ excerpt: row.excerpt, body: row.body });

        await db.$transaction(async (tx) => {
          const updated = await tx.post.updateMany({
            where: { id: row.id, version, status: row.status },
            data: {
              status: to,
              ...(to === 'published' && !row.publishedAt && { publishedAt: new Date() }),
            },
          });
          if (updated.count === 0) {
            throw new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);
          }
          await audit(
            tx,
            request,
            p,
            'post.transition',
            'post',
            row.id,
            { status: row.status },
            {
              status: to,
            },
          );
        });
        return load(row.id);
      },
    );
  }
};
