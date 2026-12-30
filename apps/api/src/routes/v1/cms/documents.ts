import { createHash, randomUUID } from 'node:crypto';
import type { Principal } from '@republica/auth';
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
  documentUploadCompleteSchema,
  documentUploadRequestSchema,
  documentUploadTicketSchema,
  documentVersionParamsSchema,
  fileLinkSchema,
  pageSchema,
  type CmsDocument,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { assertPublishable, createEditorialPolicy } from '../../../cms/policy.ts';
import { slugify, uniqueSlug } from '../../../cms/slug.ts';
import { afterCursorBy, paginateBy } from '../../../lib/cursor.ts';
import { ApiHttpError } from '../../../lib/errors.ts';
import { requirePrincipal } from '../../../plugins/access-policy.ts';
import { documentDetailSelect, toDocumentDetail, toDocumentSummary } from '../mappers.ts';
import { contentTransitionKind } from './posts.ts';
import { FILE_LINK_TTL_SECONDS, isPdf, type FileStore } from '../../../storage/file-store.ts';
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

/** Validade da autorização de envio direto (o envio começa logo a seguir). */
const UPLOAD_TTL_SECONDS = 300;

export const cmsDocumentRoutes: FastifyPluginAsyncZod<{
  db: Database;
  isDemo: boolean;
  fileStore: FileStore | null;
  documentMaxBytes: number;
}> = async (app, { db, isDemo, fileStore, documentMaxBytes }) => {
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

  async function findRef(id: string, ctx: ContentContext) {
    const row = await db.document.findFirst({
      where: { id, deletedAt: null, organizationId: ctx.organizationId },
      select: refSelect,
    });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  const slugTaken = (locale: string, exceptId?: string) => async (slug: string) =>
    (await db.document.count({
      where: { slug, locale, ...(exceptId && { id: { not: exceptId } }) },
    })) > 0;

  const stale = () => new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);

  /**
   * As mesmas rotas no painel de cada organização (`/console/organizations/:slug/cms/documents`)
   * e, até o conteúdo passar todo para lá (3B.8c-3), no CMS do painel da plataforma
   * (`/cms/documents`, o do Movimento Libertário). Cada pedido tem o seu contexto.
   */
  for (const surface of contentSurfaces(db, policy, 'document:create', 'documents')) {
    const { base, access } = surface;
    app.get(
      `${base}`,
      {
        config: { access },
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
        const ctx = await surface.context(request);
        const { query } = request;
        const rows = await db.document.findMany({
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
      `${base}/:id`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Documento no CMS (qualquer estado), com versões',
          params: withSlug(cmsIdParamsSchema),
          response: { 200: cmsDocumentWithVersionSchema, ...errors },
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
          summary: 'Criar documento (em rascunho, com a versão 1)',
          body: documentCreateSchema,
          response: { 201: cmsDocumentWithVersionSchema, ...errors },
        },
      },
      async (request, reply) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        ctx.policy.assertCanCreate(p);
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
              organizationId: ctx.organizationId,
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
      `${base}/:id`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Editar os dados do documento (CONFLICT se a versão mudou entretanto)',
          params: withSlug(cmsIdParamsSchema),
          body: documentUpdateSchema,
          response: { 200: cmsDocumentWithVersionSchema, ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const row = await findRef(request.params.id, ctx);
        ctx.policy.assertCanEdit(p, row);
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
      `${base}/:id/versions`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Nova versão do documento (o ficheiro chega numa entrega seguinte)',
          params: withSlug(cmsIdParamsSchema),
          body: documentNewVersionSchema,
          response: { 201: cmsDocumentWithVersionSchema, ...errors },
        },
      },
      async (request, reply) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const row = await findRef(request.params.id, ctx);
        ctx.policy.assertCanEdit(p, row);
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
      `${base}/:id/transition`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Mudar o estado (rever, publicar, arquivar)',
          params: withSlug(cmsIdParamsSchema),
          body: contentTransitionSchema,
          response: { 200: cmsDocumentWithVersionSchema, ...errors },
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

    // ── Ficheiros (privados; ADR-002) ──

    const needStorage = () => {
      if (!fileStore) throw new ApiHttpError('SERVICE_UNAVAILABLE');
      return fileStore;
    };

    async function findVersion(documentId: string, version: number) {
      const v = await db.documentVersion.findUnique({
        where: { documentId_version: { documentId, version } },
        select: { id: true, fileKey: true },
      });
      if (!v) throw new ApiHttpError('NOT_FOUND');
      return v;
    }

    /** Quem pode mudar o ficheiro desta versão (antes de ler ou aceitar qualquer ficheiro). */
    async function writableVersion(
      p: Principal,
      id: string,
      versionNumber: number,
      ctx: ContentContext,
    ) {
      const row = await findRef(id, ctx);
      ctx.policy.assertCanEdit(p, row);
      const version = await findVersion(row.id, versionNumber);
      // Depois de publicado, o ficheiro de uma versão não muda: cria-se uma versão nova.
      if (version.fileKey && row.publishedAt) {
        throw new ApiHttpError('CONFLICT', [{ path: 'file', issue: 'locked' }]);
      }
      return { row, version };
    }

    /** Chave interna de um envio: presa ao documento e à versão (nunca sai da API). */
    const uploadKey = (id: string, versionNumber: number, uploadId: string) =>
      `documents/${id}/v${versionNumber}-${uploadId}.pdf`;

    const fileIssue = (issue: string) =>
      new ApiHttpError('VALIDATION_ERROR', [{ path: 'file', issue }]);

    /**
     * Regista na versão um ficheiro já guardado (e verificado), com auditoria.
     * Se a BD falhar, apaga o ficheiro novo; se correr bem, apaga o anterior.
     */
    async function attachFile(
      request: FastifyRequest,
      p: Principal,
      store: FileStore,
      target: { row: { id: string }; version: { id: string; fileKey: string | null } },
      versionNumber: number,
      file: { key: string; sizeBytes: number; checksum: string },
    ) {
      const { row, version } = target;
      try {
        await db.$transaction(async (tx) => {
          await tx.documentVersion.update({
            where: { id: version.id },
            data: {
              fileKey: file.key,
              mimeType: 'application/pdf',
              sizeBytes: BigInt(file.sizeBytes),
              checksum: file.checksum,
            },
          });
          await tx.document.update({ where: { id: row.id }, data: { updatedAt: new Date() } });
          await audit(tx, request, p, 'document.file_upload', 'document', row.id, null, {
            version: versionNumber,
            sizeBytes: file.sizeBytes,
            checksum: file.checksum,
          });
        });
      } catch (error) {
        // Sem registo na BD, o ficheiro carregado não fica órfão.
        await store.delete(file.key).catch(() => undefined);
        throw error;
      }
      if (version.fileKey && version.fileKey !== file.key) {
        await store.delete(version.fileKey).catch(() => undefined);
      }
    }

    app.post(
      `${base}/:id/versions/:version/file`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Carregar o ficheiro (PDF) de uma versão do documento',
          consumes: ['multipart/form-data'],
          params: withSlug(documentVersionParamsSchema),
          response: { 200: cmsDocumentWithVersionSchema, ...errors, 503: apiErrorSchema },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const store = needStorage();
        // Permissões e estado ANTES de ler o ficheiro.
        const target = await writableVersion(p, request.params.id, request.params.version, ctx);

        const part = await request.file();
        if (!part) throw fileIssue('required');
        let bytes: Buffer;
        try {
          bytes = await part.toBuffer();
        } catch (error) {
          if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
            throw fileIssue('too_large');
          }
          throw error;
        }
        // O tipo verifica-se pelo conteúdo: o nome e o tipo enviados não contam.
        if (!isPdf(bytes)) throw fileIssue('not_pdf');

        const key = uploadKey(target.row.id, request.params.version, randomUUID());
        const checksum = createHash('sha256').update(bytes).digest('hex');
        await store.put(key, bytes, 'application/pdf');
        await attachFile(request, p, store, target, request.params.version, {
          key,
          sizeBytes: bytes.length,
          checksum,
        });
        return load(target.row.id);
      },
    );

    app.post(
      `${base}/:id/versions/:version/upload`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Autorizar o envio direto do PDF para o storage (ligação assinada, 5 min)',
          params: withSlug(documentVersionParamsSchema),
          body: documentUploadRequestSchema,
          response: { 200: documentUploadTicketSchema, ...errors, 503: apiErrorSchema },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const store = needStorage();
        const { row } = await writableVersion(p, request.params.id, request.params.version, ctx);
        const { sizeBytes } = request.body;
        if (sizeBytes > documentMaxBytes) throw fileIssue('too_large');
        const uploadId = randomUUID();
        const key = uploadKey(row.id, request.params.version, uploadId);
        return {
          uploadId,
          url: await store.signedUploadUrl(key, 'application/pdf', sizeBytes, UPLOAD_TTL_SECONDS),
          contentType: 'application/pdf' as const,
          expiresInSeconds: UPLOAD_TTL_SECONDS,
        };
      },
    );

    app.post(
      `${base}/:id/versions/:version/upload/complete`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Confirmar o envio direto: a API verifica o ficheiro e regista-o na versão',
          params: withSlug(documentVersionParamsSchema),
          body: documentUploadCompleteSchema,
          response: { 200: cmsDocumentWithVersionSchema, ...errors, 503: apiErrorSchema },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const store = needStorage();
        const target = await writableVersion(p, request.params.id, request.params.version, ctx);
        const key = uploadKey(target.row.id, request.params.version, request.body.uploadId);
        // Confirmação repetida (ex.: duplo clique): já está registado.
        if (target.version.fileKey === key) return load(target.row.id);

        // O cliente não é de confiança: tamanho e tipo verificam-se no ficheiro guardado.
        const info = await store.inspect(key, documentMaxBytes);
        if (!info) throw fileIssue('upload_missing');
        if (!info.checksum || !info.isPdf) {
          await store.delete(key).catch(() => undefined);
          throw fileIssue(info.checksum ? 'not_pdf' : 'too_large');
        }
        await attachFile(request, p, store, target, request.params.version, {
          key,
          sizeBytes: info.sizeBytes,
          checksum: info.checksum,
        });
        return load(target.row.id);
      },
    );

    app.get(
      `${base}/:id/versions/:version/file`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Ligação temporária para descarregar o ficheiro (qualquer estado)',
          params: withSlug(documentVersionParamsSchema),
          response: { 200: fileLinkSchema, ...errors, 503: apiErrorSchema },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        const store = needStorage();
        const row = await findRef(request.params.id, ctx);
        ctx.policy.assertCanRead(p, row);
        const version = await findVersion(row.id, request.params.version);
        if (!version.fileKey) throw new ApiHttpError('NOT_FOUND');
        return {
          url: await store.signedDownloadUrl(
            version.fileKey,
            `${row.slug}-v${request.params.version}.pdf`,
            FILE_LINK_TTL_SECONDS,
          ),
          expiresInSeconds: FILE_LINK_TTL_SECONDS,
        };
      },
    );
  }
};
