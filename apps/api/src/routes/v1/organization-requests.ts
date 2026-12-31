import { randomUUID } from 'node:crypto';
import type { Database, Prisma } from '@republica/database';
import {
  adminOrganizationListQuerySchema,
  adminOrganizationListSchema,
  adminOrganizationSchema,
  apiErrorSchema,
  documentUploadRequestSchema,
  documentUploadTicketSchema,
  fileLinkSchema,
  organizationDecisionSchema,
  organizationParamsSchema,
  organizationRequestResultSchema,
  organizationRequestSchema,
  FIRST_ORGANIZATION_ID,
  RESERVED_ORGANIZATION_SLUGS,
  type AdminOrganization,
  type NotificationType,
  type OrganizationDecisionAction,
  type OrganizationStatus,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { slugify, uniqueSlug } from '../../cms/slug.ts';
import { ApiHttpError } from '../../lib/errors.ts';
import { symbolVersion } from '../../lib/symbol.ts';
import type { Notifier } from '../../notifications/notifier.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';
import { FILE_LINK_TTL_SECONDS, type FileStore } from '../../storage/file-store.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
  503: apiErrorSchema,
};

/** Validade da ligação de envio do comprovativo. */
const UPLOAD_TTL_SECONDS = 300;
/** Pedidos por verificar ao mesmo tempo, por pessoa. */
export const MAX_OPEN_REQUESTS = 3;

/** O comprovativo enviado antes do pedido: guardado à parte, por pessoa. */
const proofKey = (userId: string, uploadId: string) =>
  `organizations/requests/${userId}/${uploadId}.pdf`;

const fileIssue = (issue: string) =>
  new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.proofUploadId', issue }]);

/** Por pessoa: o painel chama a API a partir do servidor, e o IP seria o dele. */
const perAccount = (max: number, timeWindow: string) => ({
  max,
  timeWindow,
  hook: 'preHandler' as const,
  keyGenerator: (request: { principal?: { userId: string } | null; ip: string }) =>
    request.principal?.userId ?? request.ip,
});

const adminSelect = {
  id: true,
  slug: true,
  kind: true,
  name: true,
  acronym: true,
  description: true,
  accentColor: true,
  website: true,
  contactEmail: true,
  isDemo: true,
  status: true,
  plan: true,
  registrationRef: true,
  registrationProofKey: true,
  statusReason: true,
  createdAt: true,
  verifiedAt: true,
  statusChangedAt: true,
  symbolKey: true,
} as const satisfies Prisma.OrganizationSelect;
type AdminRow = Prisma.OrganizationGetPayload<{ select: typeof adminSelect }>;

const toAdmin = (row: AdminRow): AdminOrganization => {
  const { id, registrationProofKey, createdAt, verifiedAt, statusChangedAt, symbolKey, ...rest } =
    row;
  return {
    ...rest,
    symbolVersion: symbolVersion(symbolKey),
    protected: id === FIRST_ORGANIZATION_ID,
    hasProof: registrationProofKey !== null,
    requestedAt: createdAt.toISOString(),
    verifiedAt: verifiedAt?.toISOString() ?? null,
    statusChangedAt: statusChangedAt?.toISOString() ?? null,
  };
};

/** De que estados sai cada decisão, e para onde vai. */
const TRANSITIONS: Record<
  OrganizationDecisionAction,
  { from: readonly OrganizationStatus[]; to: OrganizationStatus; notify: NotificationType }
> = {
  verify: { from: ['requested'], to: 'verified', notify: 'organization.verified' },
  reject: { from: ['requested'], to: 'rejected', notify: 'organization.rejected' },
  suspend: { from: ['verified'], to: 'suspended', notify: 'organization.suspended' },
  reactivate: { from: ['suspended'], to: 'verified', notify: 'organization.reactivated' },
  archive: {
    from: ['verified', 'suspended', 'rejected'],
    to: 'archived',
    notify: 'organization.archived',
  },
};

/**
 * Pedido e verificação das organizações (ADR-019, entrega 3B.4a).
 *
 * - Qualquer conta pede: dados públicos, contacto genérico, referência do registo e o
 *   comprovativo (PDF, enviado diretamente para o armazenamento privado). Quem pede fica na
 *   direção (`ORG_ADMIN`) e acompanha o pedido no painel das organizações.
 * - A equipa da plataforma (`organization:verify`) revê: vê o público, o registo e o
 *   comprovativo, nunca as pessoas (nem quem pediu). Verificar, recusar, suspender,
 *   reativar e arquivar ficam na auditoria, e a direção recebe uma notificação.
 */
export const organizationRequestRoutes: FastifyPluginAsyncZod<{
  db: Database;
  fileStore: FileStore | null;
  notifier: Notifier;
  documentMaxBytes: number;
  isDemo: boolean;
}> = async (app, { db, fileStore, notifier, documentMaxBytes, isDemo }) => {
  const needStorage = () => {
    if (!fileStore) throw new ApiHttpError('SERVICE_UNAVAILABLE');
    return fileStore;
  };

  // ───────────────────────── Quem pede ─────────────────────────

  app.post(
    '/me/organization-requests/proof',
    {
      config: { access: 'authenticated', rateLimit: perAccount(20, '1 hour') },
      schema: {
        tags: ['organizações'],
        summary: 'Autorizar o envio direto do comprovativo (PDF) para o armazenamento privado',
        body: documentUploadRequestSchema,
        response: { 200: documentUploadTicketSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const store = needStorage();
      if (request.body.sizeBytes > documentMaxBytes) {
        throw new ApiHttpError('VALIDATION_ERROR', [
          { path: 'body.sizeBytes', issue: 'too_large' },
        ]);
      }
      const uploadId = randomUUID();
      return {
        uploadId,
        url: await store.signedUploadUrl(
          proofKey(p.userId, uploadId),
          'application/pdf',
          request.body.sizeBytes,
          UPLOAD_TTL_SECONDS,
        ),
        contentType: 'application/pdf' as const,
        expiresInSeconds: UPLOAD_TTL_SECONDS,
      };
    },
  );

  app.post(
    '/me/organization-requests',
    {
      config: { access: 'authenticated', rateLimit: perAccount(5, '1 day') },
      schema: {
        tags: ['organizações'],
        summary:
          'Pedir o registo de uma organização (fica por verificar pela equipa da plataforma)',
        body: organizationRequestSchema,
        response: { 201: organizationRequestResultSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const store = needStorage();
      // A declaração já foi validada (tem de ser true); não se guarda à parte.
      const { proofUploadId, ...fields } = request.body;

      const open = await db.organization.count({
        where: { requestedById: p.userId, status: 'requested' },
      });
      if (open >= MAX_OPEN_REQUESTS) {
        throw new ApiHttpError('CONFLICT', [{ path: 'request', issue: 'too_many_open' }]);
      }

      // O cliente não é de confiança: o comprovativo verifica-se no ficheiro guardado.
      const key = proofKey(p.userId, proofUploadId);
      const info = await store.inspect(key, documentMaxBytes);
      if (!info) throw fileIssue('upload_missing');
      if (!info.checksum || !info.isPdf) {
        await store.delete(key).catch(() => undefined);
        throw fileIssue(info.checksum ? 'not_pdf' : 'too_large');
      }
      const used = await db.organization.findFirst({
        where: { registrationProofKey: key },
        select: { id: true },
      });
      if (used) throw fileIssue('upload_missing');

      const reserved = new Set<string>(RESERVED_ORGANIZATION_SLUGS);
      const slug = await uniqueSlug(
        slugify(fields.name).slice(0, 70).replace(/-+$/, ''),
        async (s) =>
          reserved.has(s) ? true : (await db.organization.count({ where: { slug: s } })) > 0,
      );

      const org = await db.$transaction(async (tx) => {
        const created = await tx.organization.create({
          data: {
            slug,
            kind: fields.kind,
            name: fields.name,
            acronym: fields.acronym ?? null,
            description: fields.description ?? null,
            contactEmail: fields.contactEmail,
            website: fields.website ?? null,
            registrationRef: fields.registrationRef,
            registrationProofKey: key,
            requestedById: p.userId,
            isDemo,
          },
          select: { id: true, slug: true, status: true },
        });
        // Quem pede fica na direção: acompanha o pedido e, depois de verificada, gere a base.
        await tx.userRole.create({
          data: {
            userId: p.userId,
            roleKey: 'ORG_ADMIN',
            scopeOrganizationId: created.id,
            grantedById: p.userId,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: p.userId,
            action: 'organization.request',
            entityType: 'organization',
            entityId: created.id,
            after: { slug, kind: fields.kind, name: fields.name },
            requestId: request.id,
          },
        });
        return created;
      });
      return reply.status(201).send({ slug: org.slug, status: org.status });
    },
  );

  // ───────────────────────── Equipa da plataforma ─────────────────────────

  async function find(slug: string) {
    const row = await db.organization.findUnique({
      where: { slug },
      select: adminSelect,
    });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  app.get(
    '/admin/organizations',
    {
      config: { access: { permission: 'organization:verify' } },
      schema: {
        tags: ['organizações'],
        summary: 'Organizações e pedidos (sem pessoas): os mais recentes primeiro',
        querystring: adminOrganizationListQuerySchema,
        response: { 200: adminOrganizationListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { status, kind } = request.query;
      const rows = await db.organization.findMany({
        where: { ...(status && { status }), ...(kind && { kind }) },
        select: adminSelect,
        orderBy: [{ createdAt: 'desc' }, { slug: 'asc' }],
        take: 200,
      });
      reply.header('cache-control', 'private, no-store');
      return { data: rows.map(toAdmin) };
    },
  );

  app.get(
    '/admin/organizations/:slug',
    {
      config: { access: { permission: 'organization:verify' } },
      schema: {
        tags: ['organizações'],
        summary: 'Uma organização ou pedido (sem pessoas)',
        params: organizationParamsSchema,
        response: { 200: adminOrganizationSchema, ...errors },
      },
    },
    async (request, reply) => {
      const row = await db.organization.findUnique({
        where: { slug: request.params.slug },
        select: adminSelect,
      });
      if (!row) throw new ApiHttpError('NOT_FOUND');
      reply.header('cache-control', 'private, no-store');
      return toAdmin(row);
    },
  );

  app.get(
    '/admin/organizations/:slug/proof',
    {
      config: { access: { permission: 'organization:verify' } },
      schema: {
        tags: ['organizações'],
        summary: 'Ligação temporária para o comprovativo do registo (fica na auditoria)',
        params: organizationParamsSchema,
        response: { 200: fileLinkSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const store = needStorage();
      const row = await find(request.params.slug);
      if (!row.registrationProofKey) throw new ApiHttpError('NOT_FOUND');
      // Quem abriu o comprovativo, e quando (é um documento de identificação da organização).
      await db.auditLog.create({
        data: {
          actorId: p.userId,
          action: 'organization.proof.view',
          entityType: 'organization',
          entityId: row.id,
          requestId: request.id,
        },
      });
      return {
        url: await store.signedDownloadUrl(
          row.registrationProofKey,
          `${row.slug}-comprovativo.pdf`,
          FILE_LINK_TTL_SECONDS,
        ),
        expiresInSeconds: FILE_LINK_TTL_SECONDS,
      };
    },
  );

  app.post(
    '/admin/organizations/:slug/decision',
    {
      config: { access: { permission: 'organization:verify' } },
      schema: {
        tags: ['organizações'],
        summary:
          'Verificar, recusar, suspender, reativar ou arquivar (com motivo, quando é negativo)',
        params: organizationParamsSchema,
        body: organizationDecisionSchema,
        response: { 200: adminOrganizationSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const { action, reason } = request.body;
      const row = await find(request.params.slug);
      // A organização n.º 1 não muda de estado enquanto as rotas atuais dependerem dela.
      if (row.id === FIRST_ORGANIZATION_ID) {
        throw new ApiHttpError('CONFLICT', [{ path: 'organization', issue: 'protected' }]);
      }
      const t = TRANSITIONS[action];
      if (!t.from.includes(row.status)) {
        throw new ApiHttpError('CONFLICT', [
          { path: 'body.action', issue: `invalid_transition:${row.status}` },
        ]);
      }
      if (action === 'verify' && !row.registrationProofKey) {
        throw new ApiHttpError('CONFLICT', [{ path: 'organization', issue: 'proof_missing' }]);
      }

      const now = new Date();
      const saved = await db.$transaction(async (tx) => {
        // Só muda se o estado ainda for o lido (duas pessoas a decidir ao mesmo tempo).
        const { count } = await tx.organization.updateMany({
          where: { id: row.id, status: row.status },
          data: {
            status: t.to,
            statusReason: reason ?? null,
            statusChangedAt: now,
            ...(action === 'verify' && { verifiedAt: now, verifiedById: p.userId }),
          },
        });
        if (count === 0) {
          throw new ApiHttpError('CONFLICT', [{ path: 'body.action', issue: 'stale' }]);
        }
        await tx.auditLog.create({
          data: {
            actorId: p.userId,
            action: `organization.${action}`,
            entityType: 'organization',
            entityId: row.id,
            before: { status: row.status },
            after: { status: t.to, ...(reason && { reason }) },
            requestId: request.id,
          },
        });
        return tx.organization.findUniqueOrThrow({ where: { id: row.id }, select: adminSelect });
      });

      // A direção da organização fica a saber (com o motivo, quando há).
      const admins = await db.userRole.findMany({
        where: { scopeOrganizationId: row.id, roleKey: 'ORG_ADMIN', revokedAt: null },
        select: { userId: true },
      });
      await notifier.notify(
        [...new Set(admins.map((a) => a.userId))].map((userId) => ({
          userId,
          type: t.notify,
          data: {
            organizationSlug: row.slug,
            organizationName: row.name,
            ...(reason && { note: reason }),
          },
        })),
      );
      return toAdmin(saved);
    },
  );
};
