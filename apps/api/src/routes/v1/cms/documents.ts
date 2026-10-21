import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  canTransitionContent,
  cmsContentListQuerySchema,
  cmsDocumentSchema,
  cmsDocumentSummarySchema,
  cmsIdParamsSchema,
  contentTransitionSchema,
  documentCreateSchema,
  documentNewVersionSchema,
  documentUpdateSchema,
  pageSchema,
  type CmsDocument,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { assertPublishable, createEditorialPolicy } from '../../../cms/policy.ts';
import { slugify, uniqueSlug } from '../../../cms/slug.ts';
import { afterCursorBy, paginateBy } from '../../../lib/cursor.ts';
import { ApiHttpError } from '../../../lib/errors.ts';
import { requirePrincipal } from '../../../plugins/access-policy.ts';
import { documentDetailSelect, toDocumentDetail, toDocumentSummary } from '../mappers.ts';
import { contentTransitionKind } from './posts.ts';
import { audit, listWhere, sentFields } from './shared.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
};

const policy = createEditorialPolicy({
  create: 'document:create',
  edit: 'document:edit',
  publish: 'document:publish',
  archive: 'document:publish',
});

const cmsSelect = {
  ...documentDetailSelect,
  status: true,
  visibility: true,
  version: true,
  createdAt: true,
} as const satisfies Prisma.DocumentSelect;

const refSelect = {
  id: true,
  authorId: true,
  status: true,
  version: true,
  currentVersion: true,
  slug: true,
  locale: true,
  publishedAt: true,
  description: true,
} as const satisfies Prisma.DocumentSelect;

/** Resposta do CMS: o detalhe público + estado, visibilidade e versão de edição. */
const cmsDocumentWithVersionSchema = cmsDocumentSchema.extend({ version: z.number().int() });

export const cmsDocumentRoutes: FastifyPluginAsyncZod<{ db: Database; isDemo: boolean }> = async (
  app,
  { db, isDemo },
) => {
  async function load(id: string): Promise<CmsDocument & { version: number }> {
    const row = await db.document.findUniqueOrThrow({ where: { id }, select: cmsSelect });
    return {
      ...toDocumentDetail(row),
      status: row.status,
      visibility: row.visibility,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async function findRef(id: string) {
    const row = await db.document.findFirst({ where: { id, deletedAt: null }, select: refSelect });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  const slugTaken = (locale: string, exceptId?: string) => async (slug: string) =>
    (await db.document.count({
      where: { slug, locale, ...(exceptId && { id: { not: exceptId } }) },
    })) > 0;

  const stale = () => new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);

  app.get(
    '/cms/documents',
    {
      config: { access: { permission: 'document:create' } },
      schema: {
        tags: ['cms'],
        summary: 'Documentos no CMS',
        querystring: cmsContentListQuerySchema,
        response: {
          200: pageSchema(cmsDocumentSummarySchema.extend({ version: z.number().int() })),
          ...errors,
        },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const { query } = request;
      const rows = await db.document.findMany({
        where: {
          deletedAt: null,
          ...(query.status && { status: query.status }),
          ...(query.locale && { locale: query.locale }),
          AND: [
            listWhere(p, query.mine ? { kind: 'own' } : policy.listScope(p), null),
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
          ...toDocumentSummary(r),
          status: r.status,
          version: r.version,
          updatedAt: r.updatedAt.toISOString(),
        })),
        nextCursor,
      };
    },
  );

  app.get(
    '/cms/documents/:id',
    {
      config: { access: { permission: 'document:create' } },
      schema: {
        tags: ['cms'],
        summary: 'Documento no CMS (qualquer estado), com versões',
        params: cmsIdParamsSchema,
        response: { 200: cmsDocumentWithVersionSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const row = await findRef(request.params.id);
      policy.assertCanRead(p, row);
      return load(row.id);
    },
  );

  app.post(
    '/cms/documents',
    {
      config: { access: { permission: 'document:create' } },
      schema: {
        tags: ['cms'],
        summary: 'Criar documento (em rascunho, com a versão 1)',
        body: documentCreateSchema,
        response: { 201: cmsDocumentWithVersionSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      policy.assertCanCreate(p);
      const { slug: wanted, locale, changeNote, ...fields } = request.body;
      const taken = slugTaken(locale);
      if (wanted && (await taken(wanted))) {
        throw new ApiHttpError('CONFLICT', [{ path: 'slug', issue: 'taken' }]);
      }
      const slug = wanted ?? (await uniqueSlug(slugify(fields.title), taken));
      const id = await db.$transaction(async (tx) => {
        const created = await tx.document.create({
          data: {
            ...fields,
            slug,
            locale,
            authorId: p.userId,
            status: 'draft',
            currentVersion: 1,
            isDemo,
            versions: {
              create: { version: 1, changeNote: changeNote ?? null, editorId: p.userId },
            },
          },
          select: { id: true },
        });
        await audit(tx, request, p, 'document.create', 'document', created.id, null, { slug });
        return created.id;
      });
      return reply.status(201).send(await load(id));
    },
  );

  app.patch(
    '/cms/documents/:id',
    {
      config: { access: { permission: 'document:create' } },
      schema: {
        tags: ['cms'],
        summary: 'Editar os dados do documento (CONFLICT se a versão mudou entretanto)',
        params: cmsIdParamsSchema,
        body: documentUpdateSchema,
        response: { 200: cmsDocumentWithVersionSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const row = await findRef(request.params.id);
      policy.assertCanEdit(p, row);
      const { version, changeNote, slug, ...fields } = request.body;
      if (version !== row.version) throw stale();
      const changes: Prisma.DocumentUncheckedUpdateManyInput = sentFields(fields);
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
        const updated = await tx.document.updateMany({
          where: { id: row.id, version },
          data: { ...changes, version: { increment: 1 } },
        });
        if (updated.count === 0) throw stale();
        await audit(
          tx,
          request,
          p,
          'document.update',
          'document',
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
    '/cms/documents/:id/versions',
    {
      config: { access: { permission: 'document:create' } },
      schema: {
        tags: ['cms'],
        summary: 'Nova versão do documento (o ficheiro chega numa entrega seguinte)',
        params: cmsIdParamsSchema,
        body: documentNewVersionSchema,
        response: { 201: cmsDocumentWithVersionSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const row = await findRef(request.params.id);
      policy.assertCanEdit(p, row);
      const { version, changeNote } = request.body;
      if (version !== row.version) throw stale();
      const next = row.currentVersion + 1;
      await db.$transaction(async (tx) => {
        const updated = await tx.document.updateMany({
          where: { id: row.id, version },
          data: { currentVersion: next, version: { increment: 1 } },
        });
        if (updated.count === 0) throw stale();
        await tx.documentVersion.create({
          data: { documentId: row.id, version: next, changeNote, editorId: p.userId },
        });
        await audit(
          tx,
          request,
          p,
          'document.new_version',
          'document',
          row.id,
          {
            currentVersion: row.currentVersion,
          },
          { currentVersion: next },
        );
      });
      return reply.status(201).send(await load(row.id));
    },
  );

  app.post(
    '/cms/documents/:id/transition',
    {
      config: { access: { permission: 'document:create' } },
      schema: {
        tags: ['cms'],
        summary: 'Mudar o estado (rever, publicar, arquivar)',
        params: cmsIdParamsSchema,
        body: contentTransitionSchema,
        response: { 200: cmsDocumentWithVersionSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const row = await findRef(request.params.id);
      const { to, version } = request.body;
      if (!canTransitionContent(row.status, to)) {
        throw new ApiHttpError('BAD_REQUEST', [
          { path: 'to', issue: `invalid_transition:${row.status}` },
        ]);
      }
      policy.assertCanTransition(p, row, contentTransitionKind(row.status, to));
      if (version !== row.version) throw stale();
      if (to === 'published') assertPublishable({ description: row.description });

      await db.$transaction(async (tx) => {
        const updated = await tx.document.updateMany({
          where: { id: row.id, version, status: row.status },
          data: {
            status: to,
            ...(to === 'published' && !row.publishedAt && { publishedAt: new Date() }),
          },
        });
        if (updated.count === 0) throw stale();
        await audit(
          tx,
          request,
          p,
          'document.transition',
          'document',
          row.id,
          {
            status: row.status,
          },
          { status: to },
        );
      });
      return load(row.id);
    },
  );
};
