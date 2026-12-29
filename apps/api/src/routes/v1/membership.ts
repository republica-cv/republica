import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  MEMBERSHIP_TEXT_VERSION,
  membershipRequestSchema,
  membershipSchema,
  myMembershipSchema,
  ONBOARDING_STEPS,
  onboardingStepBodySchema,
  type Membership,
  type MembershipStatus,
  FIRST_ORGANIZATION_ID,
  type OnboardingStep,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ApiHttpError } from '../../lib/errors.ts';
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
  onboarding: true,
  isDemo: true,
  municipality: { select: { id: true, slug: true, name: true } },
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

const ACTIVE: MembershipStatus[] = ['pending', 'approved'];

/** Estas rotas são as da filiação: quem só segue o movimento (simpatizante) não é membro. */
const asMember = <T extends { kind: string }>(row: T | null) =>
  row?.kind === 'member' ? row : null;

/**
 * Adesão ao Movimento Libertário, a organização n.º 1 (entrega 2.2; as apps ainda usam estas
 * rotas). A própria pessoa pede, vê o estado, cancela e marca o acolhimento; quem só segue
 * o movimento (simpatizante, 3B.6) não tem aqui adesão, mas pode pedi-la. A direção do
 * movimento decide no painel dele (`/console/organizations/:slug/members`, 3B.6a): a equipa
 * da plataforma já não vê membros (ADR-019). Cada passo fica em audit_logs.
 */
export const membershipRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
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
      const row = asMember(await db.organizationMember.findUnique({ where: key(userId), select }));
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
          select: { kind: true, status: true },
        });
        // Um simpatizante pode pedir a filiação; filiado ou com pedido em curso, não.
        if (current?.kind === 'member' && ACTIVE.includes(current.status)) {
          throw new ApiHttpError('CONFLICT');
        }
        const fresh = {
          kind: 'member' as const,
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
          create: { organizationId: ORG, userId, ...fresh },
          update: fresh,
          select,
        });
        await tx.consent.create({
          data: {
            userId,
            type: 'membership',
            organizationId: ORG,
            textVersion: MEMBERSHIP_TEXT_VERSION,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'membership.request',
            entityType: 'membership',
            entityId: userId,
            ...(current && { before: { kind: current.kind, status: current.status } }),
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
        const current = asMember(
          await tx.organizationMember.findUnique({
            where: key(userId),
            select: { kind: true, status: true },
          }),
        );
        // Idempotente: sem pedido ativo, não há nada a cancelar (seguir não se cancela aqui).
        if (!current || !ACTIVE.includes(current.status)) return;
        const now = new Date();
        await tx.organizationMember.update({ where: key(userId), data: { status: 'cancelled' } });
        await tx.userRole.updateMany({
          where: { userId, roleKey: 'MEMBER', scopeOrganizationId: null, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.consent.updateMany({
          where: { userId, type: 'membership', organizationId: ORG, revokedAt: null },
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
      const current = asMember(
        await db.organizationMember.findUnique({ where: key(userId), select }),
      );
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
};
