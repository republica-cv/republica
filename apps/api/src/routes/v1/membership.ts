import { authorize, SCOPED_ROLES, type Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  adminMembershipListQuerySchema,
  adminMembershipPageSchema,
  adminMembershipSchema,
  apiErrorSchema,
  MEMBERSHIP_TEXT_VERSION,
  memberParamsSchema,
  membershipDecisionSchema,
  membershipRequestSchema,
  membershipSchema,
  myMembershipSchema,
  ONBOARDING_STEPS,
  onboardingStepBodySchema,
  type AdminMembership,
  type Membership,
  type MembershipStatus,
  FIRST_ORGANIZATION_ID,
  type OnboardingStep,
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
  status: true,
  diasporaCountry: true,
  requestedAt: true,
  decidedAt: true,
  decisionNote: true,
  onboarding: true,
  isDemo: true,
  municipality: { select: { id: true, slug: true, name: true, regionId: true } },
  user: { select: { profile: { select: { displayName: true } } } },
} as const;
type Row = Prisma.OrganizationMemberGetPayload<{ select: typeof select }>;

/** As adesões destas rotas são as do Movimento Libertário, a organização n.º 1 (ADR-019). */
const ORG = FIRST_ORGANIZATION_ID;
const key = (userId: string) => ({
  organizationId_userId: { organizationId: ORG, userId },
});

const territoryOf = (row: Row) => ({
  municipality: row.municipality
    ? { id: row.municipality.id, slug: row.municipality.slug, name: row.municipality.name }
    : null,
  diasporaCountry: row.diasporaCountry,
});

const onboardingOf = (row: Row): OnboardingStep[] => {
  const done = (row.onboarding ?? {}) as Record<string, unknown>;
  return ONBOARDING_STEPS.filter((step) => typeof done[step] === 'string');
};

const toMembership = (row: Row): Membership => ({
  status: row.status,
  territory: territoryOf(row),
  requestedAt: row.requestedAt.toISOString(),
  decidedAt: row.decidedAt?.toISOString() ?? null,
  decisionNote: row.status === 'rejected' ? row.decisionNote : null,
  onboarding: row.status === 'approved' ? onboardingOf(row) : [],
});

const toAdmin = (row: Row): AdminMembership => ({
  userId: row.userId,
  displayName: row.user.profile?.displayName ?? null,
  status: row.status,
  territory: territoryOf(row),
  requestedAt: row.requestedAt.toISOString(),
  decidedAt: row.decidedAt?.toISOString() ?? null,
  decisionNote: row.decisionNote,
  isDemo: row.isDemo,
});

/** Âmbito de quem gere membros: tudo, ou só as ilhas/concelhos dos papéis com âmbito. */
export function manageScope(p: Principal): Prisma.OrganizationMemberWhereInput | null {
  const regionIds: string[] = [];
  const municipalityIds: string[] = [];
  for (const grant of p.roles) {
    if (!authorize({ ...p, roles: [grant] }, 'member:manage').allowed) continue;
    if (!SCOPED_ROLES.includes(grant.role)) return {};
    if (grant.scopeRegionId) regionIds.push(grant.scopeRegionId);
    if (grant.scopeMunicipalityId) municipalityIds.push(grant.scopeMunicipalityId);
  }
  if (regionIds.length + municipalityIds.length === 0) return null;
  return {
    OR: [
      { municipalityId: { in: municipalityIds } },
      { municipality: { regionId: { in: regionIds } } },
    ],
  };
}

/** Âmbito de um pedido: concelho (e ilha) em Cabo Verde; diáspora não tem âmbito local. */
const scopeOf = (row: Row) => ({
  municipalityId: row.municipality?.id ?? null,
  regionId: row.municipality?.regionId ?? null,
});

const ACTIVE: MembershipStatus[] = ['pending', 'approved'];

/**
 * Membros (entrega 2.2). A própria pessoa pede, vê o estado, cancela e marca o
 * acolhimento; quem tem `member:manage` decide dentro do seu âmbito (ADMIN: tudo;
 * coordenadores: o seu concelho/ilha; diáspora: só papéis nacionais). Cada passo fica em
 * audit_logs. Um pedido fora do âmbito de quem pergunta dá 404 (não se revela que existe).
 */
export const membershipRoutes: FastifyPluginAsyncZod<{ db: Database; notifier: Notifier }> = async (
  app,
  { db, notifier },
) => {
  app.get(
    '/me/membership',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['membros'],
        summary: 'O meu pedido / estado de membro',
        response: { 200: myMembershipSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const row = await db.organizationMember.findUnique({ where: key(userId), select });
      reply.header('cache-control', 'private, no-store');
      return { membership: row ? toMembership(row) : null };
    },
  );

  app.post(
    '/me/membership',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['membros'],
        summary: 'Pedir para ser membro (concelho ou diáspora, com consentimento)',
        body: membershipRequestSchema,
        response: { 201: membershipSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const { municipality: slug, diasporaCountry } = request.body;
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

      const row = await db.$transaction(async (tx) => {
        const current = await tx.organizationMember.findUnique({
          where: key(userId),
          select: { status: true },
        });
        if (current && ACTIVE.includes(current.status)) throw new ApiHttpError('CONFLICT');
        const fresh = {
          ...territory,
          status: 'pending' as const,
          requestedAt: new Date(),
          decidedAt: null,
          decidedById: null,
          decisionNote: null,
          onboarding: {},
        };
        const saved = await tx.organizationMember.upsert({
          where: key(userId),
          create: { organizationId: ORG, userId, kind: 'member', ...fresh },
          update: fresh,
          select,
        });
        await tx.consent.create({
          data: { userId, type: 'membership', textVersion: MEMBERSHIP_TEXT_VERSION },
        });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'membership.request',
            entityType: 'membership',
            entityId: userId,
            ...(current && { before: { status: current.status } }),
            after: { status: 'pending', ...territory, textVersion: MEMBERSHIP_TEXT_VERSION },
            requestId: request.id,
          },
        });
        return saved;
      });
      return reply.status(201).send(toMembership(row));
    },
  );

  app.delete(
    '/me/membership',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['membros'],
        summary: 'Cancelar o pedido ou deixar de ser membro (retira o papel MEMBER)',
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      await db.$transaction(async (tx) => {
        const current = await tx.organizationMember.findUnique({
          where: key(userId),
          select: { status: true },
        });
        // Idempotente: sem pedido ativo, não há nada a cancelar.
        if (!current || !ACTIVE.includes(current.status)) return;
        const now = new Date();
        await tx.organizationMember.update({ where: key(userId), data: { status: 'cancelled' } });
        await tx.userRole.updateMany({
          where: { userId, roleKey: 'MEMBER', revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.consent.updateMany({
          where: { userId, type: 'membership', revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'membership.cancel',
            entityType: 'membership',
            entityId: userId,
            before: { status: current.status },
            after: { status: 'cancelled' },
            requestId: request.id,
          },
        });
      });
      return reply.status(204).send(null);
    },
  );

  app.patch(
    '/me/membership/onboarding',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['membros'],
        summary: 'Marcar um passo do acolhimento como feito (idempotente)',
        body: onboardingStepBodySchema,
        response: { 200: membershipSchema, ...errors },
      },
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      const current = await db.organizationMember.findUnique({ where: key(userId), select });
      if (!current || current.status !== 'approved') throw new ApiHttpError('NOT_FOUND');
      const done = (current.onboarding ?? {}) as Record<string, string>;
      if (done[request.body.step]) return toMembership(current);
      const row = await db.organizationMember.update({
        where: key(userId),
        data: { onboarding: { ...done, [request.body.step]: new Date().toISOString() } },
        select,
      });
      return toMembership(row);
    },
  );

  // ───────────────────────── Gestão (member:manage) ─────────────────────────

  app.get(
    '/admin/memberships',
    {
      config: { access: { permission: 'member:manage' } },
      schema: {
        tags: ['membros'],
        summary: 'Pedidos de membro no meu âmbito (por defeito, os pendentes)',
        querystring: adminMembershipListQuerySchema,
        response: { 200: adminMembershipPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { status, limit, cursor } = request.query;
      const scope = manageScope(p);
      reply.header('cache-control', 'private, no-store');
      if (!scope) return { data: [], nextCursor: null };

      let after: Prisma.OrganizationMemberWhereInput = {};
      if (cursor) {
        const { publishedAt: at, id } = decodeCursor(cursor);
        after = { OR: [{ requestedAt: { lt: at } }, { requestedAt: at, userId: { lt: id } }] };
      }
      const rows = await db.organizationMember.findMany({
        where: { AND: [{ organizationId: ORG, kind: 'member', status }, scope, after] },
        select,
        orderBy: [{ requestedAt: 'desc' }, { userId: 'desc' }],
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return {
        data: page.map(toAdmin),
        nextCursor:
          rows.length > limit && last
            ? encodeCursor({ publishedAt: last.requestedAt, id: last.userId })
            : null,
      };
    },
  );

  app.post(
    '/admin/memberships/:userId/decision',
    {
      config: { access: { permission: 'member:manage' } },
      schema: {
        tags: ['membros'],
        summary: 'Aprovar (dá o papel MEMBER) ou recusar um pedido pendente',
        params: memberParamsSchema,
        body: membershipDecisionSchema,
        response: { 200: adminMembershipSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const { userId } = request.params;
      const { decision, note } = request.body;

      const row = await db.$transaction(async (tx) => {
        const current = await tx.organizationMember.findUnique({ where: key(userId), select });
        // Fora do âmbito: 404 (ser membro é um dado sensível; não se revela que existe).
        if (!current || !authorize(p, 'member:manage', scopeOf(current)).allowed) {
          throw new ApiHttpError('NOT_FOUND');
        }
        // Ninguém decide o seu próprio pedido.
        if (userId === p.userId) throw new ApiHttpError('FORBIDDEN');
        if (current.status !== 'pending') throw new ApiHttpError('CONFLICT');

        const approve = decision === 'approve';
        const saved = await tx.organizationMember.update({
          where: key(userId),
          data: {
            status: approve ? 'approved' : 'rejected',
            decidedAt: new Date(),
            decidedById: p.userId,
            decisionNote: approve ? null : (note ?? null),
          },
          select,
        });
        if (approve) {
          const hasRole = await tx.userRole.findFirst({
            where: { userId, roleKey: 'MEMBER', revokedAt: null },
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
            action: approve ? 'membership.approve' : 'membership.reject',
            entityType: 'membership',
            entityId: userId,
            before: { status: 'pending' },
            after: { status: saved.status, ...(note && !approve && { note }) },
            requestId: request.id,
          },
        });
        return saved;
      });
      await notifier.notify([
        {
          userId,
          type: decision === 'approve' ? 'membership.approved' : 'membership.rejected',
          data: decision === 'approve' ? {} : { note: note ?? null },
        },
      ]);
      return toAdmin(row);
    },
  );
};
