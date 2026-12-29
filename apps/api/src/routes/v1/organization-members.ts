import { authorize, type Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  consoleMemberListQuerySchema,
  consoleMemberPageSchema,
  consoleMemberParamsSchema,
  consoleMemberSchema,
  filiationRequestSchema,
  FIRST_ORGANIZATION_ID,
  followSchema,
  MEMBERSHIP_TEXT_VERSION,
  membershipDecisionSchema,
  myOrganizationLinkSchema,
  organizationLinkSchema,
  organizationParamsSchema,
  SUPPORTER_TEXT_VERSION,
  type ConsoleMember,
  type MembershipStatus,
  type OrganizationLink,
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

const select = {
  userId: true,
  kind: true,
  status: true,
  diasporaCountry: true,
  requestedAt: true,
  decidedAt: true,
  decisionNote: true,
  partyDeclarationAt: true,
  isDemo: true,
  municipality: { select: { id: true, slug: true, name: true } },
  user: { select: { profile: { select: { displayName: true } } } },
} as const satisfies Prisma.OrganizationMemberSelect;
type Row = Prisma.OrganizationMemberGetPayload<{ select: typeof select }>;

const ACTIVE: MembershipStatus[] = ['pending', 'approved'];

const territoryOf = (row: Row) => ({
  municipality: row.municipality,
  diasporaCountry: row.diasporaCountry,
});

const toLink = (row: Row): OrganizationLink => ({
  kind: row.kind,
  status: row.status,
  territory: territoryOf(row),
  requestedAt: row.requestedAt.toISOString(),
  decidedAt: row.decidedAt?.toISOString() ?? null,
  decisionNote: row.status === 'rejected' ? row.decisionNote : null,
});

const toConsole = (row: Row): ConsoleMember => ({
  userId: row.userId,
  displayName: row.user.profile?.displayName ?? null,
  kind: row.kind,
  status: row.status,
  territory: territoryOf(row),
  requestedAt: row.requestedAt.toISOString(),
  decidedAt: row.decidedAt?.toISOString() ?? null,
  decisionNote: row.decisionNote,
  partyDeclarationAt: row.partyDeclarationAt?.toISOString() ?? null,
  isDemo: row.isDemo,
});

/** A violação do índice da filiação partidária única (art. 14.º da Lei n.º 102/V/99). */
const isUniqueViolation = (e: unknown) => (e as { code?: string } | null)?.code === 'P2002';

/**
 * Filiados e simpatizantes de cada organização (ADR-019, entrega 3B.6a).
 *
 * - **Simpatizante:** qualquer conta segue uma organização, de imediato, com o consentimento
 *   para essa organização (a ligação a uma organização política é um dado sensível).
 * - **Filiado:** pede com o território e o consentimento; nos partidos, também a declaração
 *   de cidadania e idade (art. 13.º), e só uma filiação partidária ativa (art. 14.º, na BD:
 *   a resposta não diz em que partido). A direção da organização decide no painel dela.
 * - **Isolamento:** a equipa da plataforma não vê membros; cada organização só vê os seus e
 *   nunca sabe de que outras alguém é membro.
 * - **O Movimento Libertário** (organização n.º 1) continua a dar o papel MEMBER da
 *   plataforma a quem aprova (as consultas, sondagens e eventos só para membros dependem
 *   dele até passarem a ser de cada organização, 3B.7 e 3B.8).
 */
export const organizationMemberRoutes: FastifyPluginAsyncZod<{
  db: Database;
  notifier: Notifier;
  isDemo: boolean;
}> = async (app, { db, notifier, isDemo }) => {
  /** Uma organização verificada (as outras não aceitam filiados nem simpatizantes). */
  async function verified(slug: string) {
    const org = await db.organization.findFirst({
      where: { slug, status: 'verified' },
      select: { id: true, slug: true, name: true, kind: true },
    });
    if (!org) throw new ApiHttpError('NOT_FOUND');
    return org;
  }
  const key = (organizationId: string, userId: string) => ({
    organizationId_userId: { organizationId, userId },
  });

  // ───────────────────────── A própria pessoa ─────────────────────────

  app.get(
    '/me/organizations/:slug/link',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['organizações'],
        summary: 'A minha ligação a uma organização (filiado ou simpatizante)',
        params: organizationParamsSchema,
        response: { 200: myOrganizationLinkSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const org = await verified(request.params.slug);
      const row = await db.organizationMember.findUnique({ where: key(org.id, userId), select });
      reply.header('cache-control', 'private, no-store');
      return { link: row ? toLink(row) : null };
    },
  );

  app.put(
    '/me/organizations/:slug/follow',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['organizações'],
        summary: 'Seguir uma organização (simpatizante): imediato, com consentimento',
        params: organizationParamsSchema,
        body: followSchema,
        response: { 200: organizationLinkSchema, ...errors },
      },
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      const org = await verified(request.params.slug);
      return db.$transaction(async (tx) => {
        const current = await tx.organizationMember.findUnique({
          where: key(org.id, userId),
          select: { kind: true, status: true },
        });
        if (current && ACTIVE.includes(current.status)) {
          // Já segue (idempotente) ou já é filiado (ou pediu): não se troca sem querer.
          if (current.kind === 'supporter') {
            const row = await tx.organizationMember.findUniqueOrThrow({
              where: key(org.id, userId),
              select,
            });
            return toLink(row);
          }
          throw new ApiHttpError('CONFLICT', [{ path: 'link', issue: 'already_member' }]);
        }
        const now = new Date();
        const fresh = {
          kind: 'supporter' as const,
          status: 'approved' as const,
          municipalityId: null,
          diasporaCountry: null,
          requestedAt: now,
          decidedAt: now,
          decidedById: null,
          decisionNote: null,
          partyDeclarationAt: null,
          onboarding: {},
        };
        const row = await tx.organizationMember.upsert({
          where: key(org.id, userId),
          create: { organizationId: org.id, userId, isDemo, ...fresh },
          update: fresh,
          select,
        });
        await tx.consent.create({
          data: {
            userId,
            type: 'membership',
            organizationId: org.id,
            textVersion: SUPPORTER_TEXT_VERSION,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'organization.follow',
            entityType: 'organization_member',
            entityId: org.id,
            ...(current && { before: { kind: current.kind, status: current.status } }),
            after: { kind: 'supporter', status: 'approved', textVersion: SUPPORTER_TEXT_VERSION },
            requestId: request.id,
          },
        });
        return toLink(row);
      });
    },
  );

  /** Deixar de seguir ou de ser filiado: cancela e retira o consentimento desta organização. */
  async function leave(
    request: { id: string },
    userId: string,
    org: { id: string },
    kind: 'member' | 'supporter',
  ) {
    await db.$transaction(async (tx) => {
      const current = await tx.organizationMember.findUnique({
        where: key(org.id, userId),
        select: { kind: true, status: true },
      });
      // Idempotente: sem ligação ativa deste tipo, não há nada a fazer.
      if (!current || current.kind !== kind || !ACTIVE.includes(current.status)) return;
      const now = new Date();
      await tx.organizationMember.update({
        where: key(org.id, userId),
        data: { status: 'cancelled' },
      });
      await tx.consent.updateMany({
        where: { userId, type: 'membership', organizationId: org.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (kind === 'member' && org.id === FIRST_ORGANIZATION_ID) {
        await tx.userRole.updateMany({
          where: { userId, roleKey: 'MEMBER', scopeOrganizationId: null, revokedAt: null },
          data: { revokedAt: now },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: kind === 'member' ? 'organization.filiation.cancel' : 'organization.unfollow',
          entityType: 'organization_member',
          entityId: org.id,
          before: { kind: current.kind, status: current.status },
          after: { status: 'cancelled' },
          requestId: request.id,
        },
      });
    });
  }

  app.delete(
    '/me/organizations/:slug/follow',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['organizações'],
        summary: 'Deixar de seguir uma organização',
        params: organizationParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      await leave(request, userId, await verified(request.params.slug), 'supporter');
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/me/organizations/:slug/filiation',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['organizações'],
        summary: 'Pedir a filiação (território, consentimento; nos partidos, a declaração)',
        params: organizationParamsSchema,
        body: filiationRequestSchema,
        response: { 201: organizationLinkSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const org = await verified(request.params.slug);
      const { municipality: slug, diasporaCountry, partyDeclaration } = request.body;
      if (org.kind === 'party' && partyDeclaration !== true) {
        throw new ApiHttpError('VALIDATION_ERROR', [
          { path: 'body.partyDeclaration', issue: 'required' },
        ]);
      }
      const municipality = slug
        ? await db.municipality.findUnique({ where: { slug }, select: { id: true } })
        : null;
      if (slug && !municipality) {
        throw new ApiHttpError('VALIDATION_ERROR', [
          { path: 'body.municipality', issue: 'invalid' },
        ]);
      }
      const territory = {
        municipalityId: municipality?.id ?? null,
        diasporaCountry: diasporaCountry ?? null,
      };

      try {
        const row = await db.$transaction(async (tx) => {
          const current = await tx.organizationMember.findUnique({
            where: key(org.id, userId),
            select: { kind: true, status: true },
          });
          // Filiado ou pedido em curso: nada a pedir. Simpatizante pode pedir a filiação.
          if (current?.kind === 'member' && ACTIVE.includes(current.status)) {
            throw new ApiHttpError('CONFLICT', [{ path: 'link', issue: 'already_member' }]);
          }
          const now = new Date();
          const fresh = {
            kind: 'member' as const,
            ...territory,
            status: 'pending' as const,
            requestedAt: now,
            decidedAt: null,
            decidedById: null,
            decisionNote: null,
            partyDeclarationAt: org.kind === 'party' ? now : null,
            onboarding: {},
          };
          const saved = await tx.organizationMember.upsert({
            where: key(org.id, userId),
            create: { organizationId: org.id, userId, isDemo, ...fresh },
            update: fresh,
            select,
          });
          await tx.consent.create({
            data: {
              userId,
              type: 'membership',
              organizationId: org.id,
              textVersion: MEMBERSHIP_TEXT_VERSION,
            },
          });
          await tx.auditLog.create({
            data: {
              actorId: userId,
              action: 'organization.filiation.request',
              entityType: 'organization_member',
              entityId: org.id,
              ...(current && { before: { kind: current.kind, status: current.status } }),
              after: {
                kind: 'member',
                status: 'pending',
                ...territory,
                textVersion: MEMBERSHIP_TEXT_VERSION,
                ...(org.kind === 'party' && { partyDeclaration: true }),
              },
              requestId: request.id,
            },
          });
          return saved;
        });
        return reply.status(201).send(toLink(row));
      } catch (e) {
        // Já filiado (ou com pedido) noutro partido: a BD recusa, e não se diz onde.
        if (isUniqueViolation(e)) {
          throw new ApiHttpError('CONFLICT', [{ path: 'link', issue: 'party_member_elsewhere' }]);
        }
        throw e;
      }
    },
  );

  app.delete(
    '/me/organizations/:slug/filiation',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['organizações'],
        summary: 'Retirar o pedido ou deixar de ser filiado',
        params: organizationParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      await leave(request, userId, await verified(request.params.slug), 'member');
      return reply.status(204).send(null);
    },
  );

  // ───────────────────────── A direção da organização (member:manage) ─────────────────────────

  /** A organização, se a pessoa tiver `member:manage` nela; senão 404 (não se revela nada). */
  async function managed(p: Principal, slug: string) {
    const org = await db.organization.findUnique({
      where: { slug },
      select: { id: true, slug: true, name: true, kind: true, status: true },
    });
    if (!org) throw new ApiHttpError('NOT_FOUND');
    const result = authorize(p, 'member:manage', { organizationId: org.id });
    if (!result.allowed) {
      // Com papel mas sem o segundo fator: diz-se; sem papel nenhum: 404.
      if (p.roles.some((g) => g.scopeOrganizationId === org.id)) {
        throw new ApiHttpError(result.reason);
      }
      throw new ApiHttpError('NOT_FOUND');
    }
    return org;
  }

  app.get(
    '/console/organizations/:slug/members',
    {
      config: { access: 'authenticated' },
      schema: {
        tags: ['organizações'],
        summary: 'Filiados e simpatizantes da organização (por defeito, os pedidos pendentes)',
        params: organizationParamsSchema,
        querystring: consoleMemberListQuerySchema,
        response: { 200: consoleMemberPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const org = await managed(p, request.params.slug);
      const { status, kind, limit, cursor } = request.query;
      let after: Prisma.OrganizationMemberWhereInput = {};
      if (cursor) {
        const { publishedAt: at, id } = decodeCursor(cursor);
        after = { OR: [{ requestedAt: { lt: at } }, { requestedAt: at, userId: { lt: id } }] };
      }
      const rows = await db.organizationMember.findMany({
        where: { AND: [{ organizationId: org.id, kind, status }, after] },
        select,
        orderBy: [{ requestedAt: 'desc' }, { userId: 'desc' }],
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      reply.header('cache-control', 'private, no-store');
      return {
        data: page.map(toConsole),
        nextCursor:
          rows.length > limit && last
            ? encodeCursor({ publishedAt: last.requestedAt, id: last.userId })
            : null,
      };
    },
  );

  app.post(
    '/console/organizations/:slug/members/:userId/decision',
    {
      config: { access: 'authenticated' },
      schema: {
        tags: ['organizações'],
        summary: 'Aprovar ou recusar um pedido de filiação pendente (com motivo, se recusar)',
        params: consoleMemberParamsSchema,
        body: membershipDecisionSchema,
        response: { 200: consoleMemberSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const org = await managed(p, request.params.slug);
      if (org.status !== 'verified') {
        throw new ApiHttpError('CONFLICT', [{ path: 'organization', issue: org.status }]);
      }
      const { userId } = request.params;
      const { decision, note } = request.body;
      // Ninguém decide o seu próprio pedido.
      if (userId === p.userId) throw new ApiHttpError('FORBIDDEN');

      const approve = decision === 'approve';
      const row = await db.$transaction(async (tx) => {
        const current = await tx.organizationMember.findUnique({
          where: key(org.id, userId),
          select: { kind: true, status: true },
        });
        if (!current || current.kind !== 'member') throw new ApiHttpError('NOT_FOUND');
        if (current.status !== 'pending') throw new ApiHttpError('CONFLICT');
        const saved = await tx.organizationMember.update({
          where: key(org.id, userId),
          data: {
            status: approve ? 'approved' : 'rejected',
            decidedAt: new Date(),
            decidedById: p.userId,
            decisionNote: approve ? null : (note ?? null),
          },
          select,
        });
        // O movimento (n.º 1) ainda dá o papel MEMBER da plataforma (ver acima).
        if (approve && org.id === FIRST_ORGANIZATION_ID) {
          const hasRole = await tx.userRole.findFirst({
            where: { userId, roleKey: 'MEMBER', scopeOrganizationId: null, revokedAt: null },
            select: { id: true },
          });
          if (!hasRole) {
            await tx.userRole.create({
              data: { userId, roleKey: 'MEMBER', grantedById: p.userId },
            });
          }
        }
        await tx.auditLog.create({
          data: {
            actorId: p.userId,
            action: approve ? 'organization.filiation.approve' : 'organization.filiation.reject',
            entityType: 'organization_member',
            entityId: org.id,
            before: { userId, status: 'pending' },
            after: { userId, status: saved.status, ...(note && !approve && { note }) },
            requestId: request.id,
          },
        });
        return saved;
      });
      await notifier.notify([
        {
          userId,
          type: approve ? 'membership.approved' : 'membership.rejected',
          data: {
            organizationSlug: org.slug,
            organizationName: org.name,
            ...(!approve && { note: note ?? null }),
          },
        },
      ]);
      return toConsole(row);
    },
  );
};
