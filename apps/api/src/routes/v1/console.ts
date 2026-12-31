import {
  authorize,
  organizationPermissions,
  organizationRoles,
  type Permission,
  type Principal,
} from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  consoleOrganizationListSchema,
  consoleOrganizationSchema,
  organizationParamsSchema,
  organizationProfileUpdateSchema,
  teamAddSchema,
  teamGrantParamsSchema,
  teamListSchema,
  teamMemberSchema,
  type ConsoleOrganization,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AccountProvider } from '../../auth/accounts.ts';
import { ApiHttpError } from '../../lib/errors.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
  503: apiErrorSchema,
};

const select = {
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
  verifiedAt: true,
  statusReason: true,
} as const satisfies Prisma.OrganizationSelect;
type Row = Prisma.OrganizationGetPayload<{ select: typeof select }>;

const toConsole = (row: Row, p: Principal): ConsoleOrganization => {
  const { id, verifiedAt, ...rest } = row;
  return {
    ...rest,
    verifiedAt: verifiedAt?.toISOString() ?? null,
    roles: organizationRoles(p, id),
    permissions: organizationPermissions(p, id),
  };
};

/** Só as organizações ativas aceitam mudanças (suspensas e arquivadas ficam só de leitura). */
const WRITABLE = new Set(['verified']);

const grantSelect = {
  id: true,
  userId: true,
  roleKey: true,
  createdAt: true,
  user: { select: { profile: { select: { displayName: true } } } },
  // O território da coordenação (3B.8c-4).
  scopeRegion: { select: { slug: true, name: true } },
  scopeMunicipality: { select: { slug: true, name: true } },
} as const satisfies Prisma.UserRoleSelect;
type Grant = Prisma.UserRoleGetPayload<{ select: typeof grantSelect }>;
const toMember = (g: Grant) => ({
  grantId: g.id,
  userId: g.userId,
  displayName: g.user.profile?.displayName ?? null,
  role: g.roleKey,
  region: g.scopeRegion,
  municipality: g.scopeMunicipality,
  grantedAt: g.createdAt.toISOString(),
});

/**
 * Painel das organizações (ADR-019, entrega 3B.3a): a equipa de cada organização gere o
 * perfil e a equipa. Tudo se decide com o âmbito da organização: os papéis da plataforma
 * não contam aqui, e quem não tem papel na organização recebe 404 (não se revela nada).
 * Os papéis administrativos pedem o segundo fator, como na plataforma.
 */
export const consoleRoutes: FastifyPluginAsyncZod<{
  db: Database;
  accounts: AccountProvider | null;
}> = async (app, { db, accounts }) => {
  /** A organização, se a pessoa tiver algum papel nela; senão 404. */
  async function loadFor(p: Principal, slug: string) {
    const row = await db.organization.findUnique({ where: { slug }, select });
    if (!row || organizationRoles(p, row.id).length === 0) {
      // Também 404 quando só falta o segundo fator: o papel existe mas não conta ainda.
      const pending = row && p.roles.some((g) => g.scopeOrganizationId === row.id);
      if (pending) throw new ApiHttpError('MFA_REQUIRED');
      throw new ApiHttpError('NOT_FOUND');
    }
    return row;
  }

  function ensure(p: Principal, permission: Permission, row: Row) {
    const result = authorize(p, permission, { organizationId: row.id });
    if (!result.allowed) throw new ApiHttpError(result.reason);
    if (!WRITABLE.has(row.status)) {
      throw new ApiHttpError('CONFLICT', [{ path: 'organization', issue: row.status }]);
    }
  }

  async function audit(
    tx: Prisma.TransactionClient,
    actorId: string,
    requestId: string,
    action: string,
    entityId: string,
    before: Prisma.InputJsonValue | undefined,
    after: Prisma.InputJsonValue | undefined,
  ) {
    await tx.auditLog.create({
      data: {
        actorId,
        action,
        entityType: 'organization',
        entityId,
        ...(before !== undefined && { before }),
        ...(after !== undefined && { after }),
        requestId,
      },
    });
  }

  app.get(
    '/console/organizations',
    {
      config: { access: 'authenticated' },
      schema: {
        tags: ['organizações'],
        summary: 'As organizações onde tenho papel (painel das organizações)',
        response: { 200: consoleOrganizationListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const ids = [
        ...new Set(p.roles.flatMap((g) => (g.scopeOrganizationId ? [g.scopeOrganizationId] : []))),
      ];
      const rows = ids.length
        ? await db.organization.findMany({
            where: { id: { in: ids } },
            select,
            orderBy: [{ name: 'asc' }, { slug: 'asc' }],
          })
        : [];
      reply.header('cache-control', 'private, no-store');
      return { data: rows.map((r) => toConsole(r, p)) };
    },
  );

  app.get(
    '/console/organizations/:slug',
    {
      config: { access: 'authenticated' },
      schema: {
        tags: ['organizações'],
        summary: 'Uma organização onde tenho papel',
        params: organizationParamsSchema,
        response: { 200: consoleOrganizationSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const row = await loadFor(p, request.params.slug);
      reply.header('cache-control', 'private, no-store');
      return toConsole(row, p);
    },
  );

  app.patch(
    '/console/organizations/:slug',
    {
      config: { access: 'authenticated' },
      schema: {
        tags: ['organizações'],
        summary: 'Mudar o perfil: sigla, descrição, cor, contacto e site (organization:manage)',
        params: organizationParamsSchema,
        body: organizationProfileUpdateSchema,
        response: { 200: consoleOrganizationSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const row = await loadFor(p, request.params.slug);
      ensure(p, 'organization:manage', row);
      // Só os campos enviados (exactOptionalPropertyTypes: sem chaves undefined).
      const data = Object.fromEntries(
        Object.entries(request.body).filter(([, v]) => v !== undefined),
      ) as Prisma.OrganizationUpdateInput & Record<string, Prisma.InputJsonValue | null>;
      const saved = await db.$transaction(async (tx) => {
        const updated = await tx.organization.update({ where: { id: row.id }, data, select });
        const before = Object.fromEntries(
          Object.keys(data).map((k) => [k, row[k as keyof Row] as Prisma.InputJsonValue]),
        );
        await audit(tx, p.userId, request.id, 'organization.profile', row.id, before, data);
        return updated;
      });
      return toConsole(saved, p);
    },
  );

  // ───────────────────────── Equipa (organization:manage) ─────────────────────────

  /** Uma ilha ou um concelho que não existe: erro no campo. */
  const invalidTerritory = (field: 'region' | 'municipality'): never => {
    throw new ApiHttpError('VALIDATION_ERROR', [{ path: `body.${field}`, issue: 'invalid' }]);
  };

  const activeGrants = (organizationId: string) => ({
    scopeOrganizationId: organizationId,
    revokedAt: null,
  });

  app.get(
    '/console/organizations/:slug/team',
    {
      config: { access: 'authenticated' },
      schema: {
        tags: ['organizações'],
        summary: 'A equipa da organização (papéis atribuídos)',
        params: organizationParamsSchema,
        response: { 200: teamListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const row = await loadFor(p, request.params.slug);
      const result = authorize(p, 'organization:manage', { organizationId: row.id });
      if (!result.allowed) throw new ApiHttpError(result.reason);
      const grants = await db.userRole.findMany({
        where: activeGrants(row.id),
        select: grantSelect,
        orderBy: [{ roleKey: 'asc' }, { createdAt: 'asc' }],
      });
      reply.header('cache-control', 'private, no-store');
      return { data: grants.map(toMember) };
    },
  );

  app.post(
    '/console/organizations/:slug/team',
    {
      config: {
        access: 'authenticated',
        // Procurar contas por email: limite próprio (a lista de quem tem conta não se adivinha),
        // por pessoa: o painel chama a API a partir do servidor, e o IP seria o dele.
        rateLimit: {
          max: 30,
          timeWindow: '1 hour',
          hook: 'preHandler',
          keyGenerator: (request) => request.principal?.userId ?? request.ip,
        },
      },
      schema: {
        tags: ['organizações'],
        summary: 'Dar um papel na organização a uma pessoa com conta (por email)',
        params: organizationParamsSchema,
        body: teamAddSchema,
        response: { 201: teamMemberSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const row = await loadFor(p, request.params.slug);
      ensure(p, 'organization:manage', row);
      if (!accounts) throw new ApiHttpError('SERVICE_UNAVAILABLE');
      const { email, role, region, municipality } = request.body;
      // O território da coordenação: uma ilha ou um concelho que existam (o esquema já exige o
      // certo para cada papel).
      const scope = {
        scopeRegionId: region
          ? ((await db.region.findUnique({ where: { slug: region }, select: { id: true } }))?.id ??
            invalidTerritory('region'))
          : null,
        scopeMunicipalityId: municipality
          ? ((
              await db.municipality.findUnique({
                where: { slug: municipality },
                select: { id: true },
              })
            )?.id ?? invalidTerritory('municipality'))
          : null,
      };
      const noAccount = new ApiHttpError('VALIDATION_ERROR', [
        { path: 'body.email', issue: 'no_account' },
      ]);
      const account = await accounts.findByEmail(email).catch((e: unknown) => {
        request.log.error({ err: e }, 'Equipa: fornecedor de contas indisponível');
        throw new ApiHttpError('SERVICE_UNAVAILABLE');
      });
      // Só contas confirmadas que já entraram na plataforma (têm perfil na nossa BD).
      const user = account?.confirmed
        ? await db.user.findFirst({
            where: { id: account.userId, status: 'active', deletedAt: null },
            select: { id: true },
          })
        : null;
      if (!user) throw noAccount;

      const grant = await db.$transaction(async (tx) => {
        // O mesmo papel no mesmo território (outra ilha ou outro concelho é outro papel).
        const existing = await tx.userRole.findFirst({
          where: { ...activeGrants(row.id), userId: user.id, roleKey: role, ...scope },
          select: { id: true },
        });
        if (existing) throw new ApiHttpError('CONFLICT', [{ path: 'body.role', issue: 'exists' }]);
        const created = await tx.userRole.create({
          data: {
            userId: user.id,
            roleKey: role,
            scopeOrganizationId: row.id,
            ...scope,
            grantedById: p.userId,
          },
          select: grantSelect,
        });
        await audit(tx, p.userId, request.id, 'organization.team.add', row.id, undefined, {
          userId: user.id,
          role,
          ...(region && { region }),
          ...(municipality && { municipality }),
        });
        return created;
      });
      return reply.status(201).send(toMember(grant));
    },
  );

  app.delete(
    '/console/organizations/:slug/team/:grantId',
    {
      config: { access: 'authenticated' },
      schema: {
        tags: ['organizações'],
        summary: 'Retirar um papel da equipa (nunca a última direção)',
        params: teamGrantParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const row = await loadFor(p, request.params.slug);
      ensure(p, 'organization:manage', row);
      await db.$transaction(async (tx) => {
        const grant = await tx.userRole.findFirst({
          where: { ...activeGrants(row.id), id: request.params.grantId },
          select: { id: true, userId: true, roleKey: true },
        });
        if (!grant) throw new ApiHttpError('NOT_FOUND');
        if (grant.roleKey === 'ORG_ADMIN') {
          const admins = await tx.userRole.count({
            where: { ...activeGrants(row.id), roleKey: 'ORG_ADMIN' },
          });
          // A organização nunca fica sem direção (senão ninguém a gere).
          if (admins <= 1) {
            throw new ApiHttpError('CONFLICT', [{ path: 'grant', issue: 'last_admin' }]);
          }
        }
        await tx.userRole.update({ where: { id: grant.id }, data: { revokedAt: new Date() } });
        await audit(
          tx,
          p.userId,
          request.id,
          'organization.team.remove',
          row.id,
          {
            userId: grant.userId,
            role: grant.roleKey,
          },
          undefined,
        );
      });
      return reply.status(204).send(null);
    },
  );
};
