import { authorize, SCOPED_ROLES, type Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  adminApplicationListSchema,
  adminOpportunityListQuerySchema,
  adminOpportunityPageSchema,
  adminOpportunitySchema,
  apiErrorSchema,
  applicationCreateSchema,
  idParamsSchema,
  myApplicationListSchema,
  myApplicationSchema,
  myVolunteerSchema,
  notifyMatchesResultSchema,
  opportunityCreateSchema,
  opportunityListQuerySchema,
  opportunityMatchListSchema,
  opportunityPageSchema,
  opportunityParamsSchema,
  opportunitySchema,
  opportunityUpdateSchema,
  volunteerProfileInputSchema,
  type AdminOpportunity,
  type Opportunity,
  type OpportunityMatch,
  type VolunteerProfile,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { slugify, uniqueSlug } from '../../cms/slug.ts';
import { afterCursor, afterCursorBy, paginate, paginateBy } from '../../lib/cursor.ts';
import { ApiHttpError } from '../../lib/errors.ts';
import { matchScore } from '../../lib/matching.ts';
import type { Notifier } from '../../notifications/notifier.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';
import { sentFields } from './cms/shared.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
};

/** Quantos voluntários se avisam, no máximo, por oportunidade. */
const NOTIFY_MAX = 500;

const opportunitySelect = {
  id: true,
  slug: true,
  title: true,
  description: true,
  areas: true,
  skills: true,
  availability: true,
  remote: true,
  municipalityId: true,
  spots: true,
  startsOn: true,
  endsOn: true,
  status: true,
  createdById: true,
  notifiedAt: true,
  isDemo: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  municipality: { select: { slug: true, name: true, regionId: true } },
} as const satisfies Prisma.VolunteerOpportunitySelect;
type OpportunityRow = Prisma.VolunteerOpportunityGetPayload<{ select: typeof opportunitySelect }>;

const volunteerSelect = {
  areas: true,
  skills: true,
  availability: true,
  remote: true,
  municipalityId: true,
  diasporaCountry: true,
  note: true,
  suggestions: true,
  updatedAt: true,
  municipality: { select: { slug: true, name: true, regionId: true } },
} as const satisfies Prisma.VolunteerSelect;
type VolunteerRow = Prisma.VolunteerGetPayload<{ select: typeof volunteerSelect }>;

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const conflict = (issue: string) => new ApiHttpError('CONFLICT', [{ path: 'opportunity', issue }]);

const toProfile = (v: VolunteerRow): VolunteerProfile => ({
  areas: v.areas,
  skills: v.skills,
  availability: v.availability,
  remote: v.remote,
  municipality: v.municipality ? { slug: v.municipality.slug, name: v.municipality.name } : null,
  diasporaCountry: v.diasporaCountry,
  note: v.note,
  suggestions: v.suggestions,
  updatedAt: v.updatedAt.toISOString(),
});

function base(row: OpportunityRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    areas: row.areas,
    skills: row.skills,
    availability: row.availability,
    remote: row.remote,
    municipality: row.municipality
      ? { slug: row.municipality.slug, name: row.municipality.name }
      : null,
    spots: row.spots,
    startsOn: day(row.startsOn),
    endsOn: day(row.endsOn),
    isDemo: row.isDemo,
  };
}

/** Território de uma oportunidade (para os papéis com âmbito); nacional: sem território. */
const scopeOf = (row: {
  municipalityId: string | null;
  municipality: { regionId: string } | null;
}) => ({
  municipalityId: row.municipalityId,
  regionId: row.municipality?.regionId ?? null,
});

/**
 * O que quem gere pode ver: tudo (papéis nacionais) ou só as oportunidades das suas
 * ilhas/concelhos (coordenação). As nacionais (sem concelho) são só da equipa nacional.
 */
function manageScope(p: Principal): Prisma.VolunteerOpportunityWhereInput | null {
  const regionIds: string[] = [];
  const municipalityIds: string[] = [];
  for (const grant of p.roles) {
    if (!authorize({ ...p, roles: [grant] }, 'volunteer:manage').allowed) continue;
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

/**
 * Voluntariado com matching (entrega 2.10). Qualquer conta se regista (`volunteer:join`);
 * a equipa e a coordenação local criam oportunidades no seu território (`volunteer:manage`).
 * O perfil nunca sai do servidor: quem gere só recebe nome, email e concelho de quem se
 * candidata (com consentimento). As sugestões dizem porquê, sem dados de ninguém.
 */
export const volunteeringRoutes: FastifyPluginAsyncZod<{
  db: Database;
  notifier: Notifier;
  isDemo: boolean;
}> = async (app, { db, notifier, isDemo }) => {
  /** A minha candidatura em cada oportunidade (só com sessão). */
  async function present(rows: OpportunityRow[], principal: Principal | null) {
    const mine = principal
      ? new Map(
          (
            await db.volunteerApplication.findMany({
              where: { userId: principal.userId, opportunityId: { in: rows.map((r) => r.id) } },
              select: { opportunityId: true, status: true },
            })
          ).map((a) => [a.opportunityId, a.status]),
        )
      : new Map();
    return rows.map((row): Opportunity => ({
      ...base(row),
      status: row.status === 'closed' ? 'closed' : 'open',
      publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
      me: principal ? { status: mine.get(row.id) ?? null } : null,
    }));
  }

  async function toAdmin(row: OpportunityRow): Promise<AdminOpportunity> {
    const counts = await db.volunteerApplication.groupBy({
      by: ['status'],
      where: { opportunityId: row.id },
      _count: { _all: true },
    });
    const count = (status: string) => counts.find((c) => c.status === status)?._count._all ?? 0;
    return {
      ...base(row),
      status: row.status,
      applications: {
        pending: count('pending'),
        accepted: count('accepted'),
        declined: count('declined'),
      },
      notifiedAt: row.notifiedAt?.toISOString() ?? null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Uma oportunidade que quem pede pode gerir (fora do âmbito: 404, não se revela). */
  async function loadManaged(p: Principal, id: string) {
    const row = await db.volunteerOpportunity.findUnique({
      where: { id },
      select: opportunitySelect,
    });
    if (!row || !authorize(p, 'volunteer:manage', scopeOf(row)).allowed) {
      throw new ApiHttpError('NOT_FOUND');
    }
    return row;
  }

  /** Concelho por slug → id e ilha; tem de estar no âmbito de quem gere. */
  async function placeFor(p: Principal, slug: string | null | undefined) {
    const m = slug
      ? await db.municipality.findUnique({ where: { slug }, select: { id: true, regionId: true } })
      : null;
    if (slug && !m) {
      throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.municipality', issue: 'invalid' }]);
    }
    const scope = { municipalityId: m?.id ?? null, regionId: m?.regionId ?? null };
    if (!authorize(p, 'volunteer:manage', scope).allowed) {
      throw new ApiHttpError('VALIDATION_ERROR', [
        { path: 'body.municipality', issue: 'out_of_scope' },
      ]);
    }
    return m?.id ?? null;
  }

  async function audit(
    tx: Prisma.TransactionClient,
    request: FastifyRequest,
    actorId: string,
    action: string,
    entityId: string,
    after: Record<string, unknown> | null,
  ) {
    await tx.auditLog.create({
      data: {
        actorId,
        action,
        entityType: 'volunteer_opportunity',
        entityId,
        ...(after && { after: after as Prisma.InputJsonValue }),
        requestId: request.id,
      },
    });
  }

  const setCache = (request: FastifyRequest, reply: { header(k: string, v: string): unknown }) => {
    if (request.principal) {
      reply.header('cache-control', 'private, no-store');
    } else {
      reply.header('cache-control', 'public, max-age=30');
      reply.header('vary', 'Authorization');
    }
  };

  // ───────────────────────── Oportunidades (público) ─────────────────────────

  app.get(
    '/volunteering/opportunities',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['voluntariado'],
        summary:
          'Oportunidades abertas (mais recentes primeiro); filtro por área, concelho e à distância',
        querystring: opportunityListQuerySchema,
        response: { 200: opportunityPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { area, municipality, remote, limit, cursor } = request.query;
      const rows = await db.volunteerOpportunity.findMany({
        where: {
          AND: [
            { status: 'open', publishedAt: { not: null } },
            area ? { areas: { has: area } } : {},
            municipality ? { municipality: { slug: municipality } } : {},
            remote === 'true' ? { remote: true } : {},
            afterCursor(cursor),
          ],
        },
        select: opportunitySelect,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginate(rows, limit);
      setCache(request, reply);
      return { data: await present(page, request.principal), nextCursor };
    },
  );

  app.get(
    '/volunteering/opportunities/:slug',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['voluntariado'],
        summary: 'Uma oportunidade (aberta ou fechada)',
        params: opportunityParamsSchema,
        response: { 200: opportunitySchema, ...errors },
      },
    },
    async (request, reply) => {
      const row = await db.volunteerOpportunity.findFirst({
        where: { slug: request.params.slug, status: { in: ['open', 'closed'] } },
        select: opportunitySelect,
      });
      if (!row) throw new ApiHttpError('NOT_FOUND');
      setCache(request, reply);
      const [one] = await present([row], request.principal);
      return one as Opportunity;
    },
  );

  // ───────────────────────── O meu perfil e sugestões ─────────────────────────

  app.get(
    '/me/volunteer',
    {
      config: { access: { permission: 'volunteer:join' } },
      schema: {
        tags: ['voluntariado'],
        summary: 'O meu perfil de voluntário (null: ainda não me registei)',
        response: { 200: myVolunteerSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const row = await db.volunteer.findUnique({
        where: { userId: p.userId },
        select: volunteerSelect,
      });
      reply.header('cache-control', 'private, no-store');
      return { profile: row ? toProfile(row) : null };
    },
  );

  app.put(
    '/me/volunteer',
    {
      config: { access: { permission: 'volunteer:join' } },
      schema: {
        tags: ['voluntariado'],
        summary:
          'Registar-me ou atualizar o meu perfil (áreas, competências, disponibilidade, concelho)',
        body: volunteerProfileInputSchema,
        response: { 200: myVolunteerSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const { municipality, diasporaCountry, note, ...rest } = request.body;
      const m = municipality
        ? await db.municipality.findUnique({ where: { slug: municipality }, select: { id: true } })
        : null;
      if (municipality && !m) {
        throw new ApiHttpError('VALIDATION_ERROR', [
          { path: 'body.municipality', issue: 'invalid' },
        ]);
      }
      const data = {
        ...rest,
        municipalityId: m?.id ?? null,
        diasporaCountry: diasporaCountry ?? null,
        note: note || null,
      };
      const row = await db.volunteer.upsert({
        where: { userId: p.userId },
        create: { userId: p.userId, ...data, isDemo },
        update: data,
        select: volunteerSelect,
      });
      return { profile: toProfile(row) };
    },
  );

  app.delete(
    '/me/volunteer',
    {
      config: { access: { permission: 'volunteer:join' } },
      schema: {
        tags: ['voluntariado'],
        summary: 'Apagar o meu perfil (deixo de receber sugestões; as candidaturas ficam)',
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      await db.volunteer.deleteMany({ where: { userId: p.userId } });
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/me/volunteer/matches',
    {
      config: { access: { permission: 'volunteer:join' } },
      schema: {
        tags: ['voluntariado'],
        summary:
          'Oportunidades abertas que servem ao meu perfil, com o porquê (as melhores primeiro)',
        response: { 200: opportunityMatchListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      reply.header('cache-control', 'private, no-store');
      const v = await db.volunteer.findUnique({
        where: { userId: p.userId },
        select: volunteerSelect,
      });
      if (!v) return { data: [] };
      const rows = await db.volunteerOpportunity.findMany({
        where: {
          status: 'open',
          publishedAt: { not: null },
          applications: { none: { userId: p.userId } },
        },
        select: opportunitySelect,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: 200,
      });
      const volunteer = { ...v, regionId: v.municipality?.regionId ?? null };
      const scored = rows
        .map((row) => ({
          row,
          match: matchScore(volunteer, { ...row, regionId: row.municipality?.regionId ?? null }),
        }))
        .filter((s): s is { row: OpportunityRow; match: NonNullable<typeof s.match> } =>
          Boolean(s.match),
        )
        .sort((a, b) => b.match.score - a.match.score)
        .slice(0, 20);
      const presented = await present(
        scored.map((s) => s.row),
        p,
      );
      return {
        data: scored.map((s, i): OpportunityMatch => ({
          opportunity: presented[i] as Opportunity,
          score: s.match.score,
          reasons: s.match.reasons,
        })),
      };
    },
  );

  // ───────────────────────── Candidaturas ─────────────────────────

  app.get(
    '/me/volunteer/applications',
    {
      config: { access: { permission: 'volunteer:join' } },
      schema: {
        tags: ['voluntariado'],
        summary: 'As minhas candidaturas (mais recentes primeiro)',
        response: { 200: myApplicationListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const rows = await db.volunteerApplication.findMany({
        where: { userId: p.userId, opportunity: { status: { in: ['open', 'closed'] } } },
        select: {
          status: true,
          message: true,
          createdAt: true,
          decidedAt: true,
          opportunity: { select: { id: true, slug: true, title: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      reply.header('cache-control', 'private, no-store');
      return {
        data: rows.map((r) => ({
          opportunity: {
            ...r.opportunity,
            status: r.opportunity.status === 'closed' ? ('closed' as const) : ('open' as const),
          },
          status: r.status,
          message: r.message,
          createdAt: r.createdAt.toISOString(),
          decidedAt: r.decidedAt?.toISOString() ?? null,
        })),
      };
    },
  );

  app.post(
    '/me/volunteer/applications',
    {
      config: {
        access: { permission: 'volunteer:join' },
        rateLimit: { max: 20, timeWindow: '1 day' },
      },
      schema: {
        tags: ['voluntariado'],
        summary:
          'Candidatar-me (com consentimento de partilha do nome, email e concelho; CONFLICT `closed` ou `already_applied`)',
        body: applicationCreateSchema,
        response: { 201: myApplicationSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { opportunityId, message } = request.body;
      const row = await db.volunteerOpportunity.findFirst({
        where: { id: opportunityId, status: { in: ['open', 'closed'] } },
        select: opportunitySelect,
      });
      if (!row) throw new ApiHttpError('NOT_FOUND');
      if (row.status !== 'open') throw conflict('closed');
      const existing = await db.volunteerApplication.count({
        where: { opportunityId, userId: p.userId },
      });
      if (existing > 0) throw conflict('already_applied');
      const created = await db.volunteerApplication.create({
        data: { opportunityId, userId: p.userId, message: message || null, consentAt: new Date() },
        select: { status: true, message: true, createdAt: true, decidedAt: true },
      });
      // Quem criou a oportunidade fica a saber (sem dados da pessoa na notificação).
      if (row.createdById && row.createdById !== p.userId) {
        await notifier.notify([
          {
            userId: row.createdById,
            type: 'volunteer.applied',
            data: { opportunitySlug: row.slug, opportunityTitle: row.title },
          },
        ]);
      }
      return reply.status(201).send({
        opportunity: { id: row.id, slug: row.slug, title: row.title, status: 'open' as const },
        status: created.status,
        message: created.message,
        createdAt: created.createdAt.toISOString(),
        decidedAt: null,
      });
    },
  );

  app.delete(
    '/me/volunteer/applications/:id',
    {
      config: { access: { permission: 'volunteer:join' } },
      schema: {
        tags: ['voluntariado'],
        summary: 'Retirar a minha candidatura a uma oportunidade (id da oportunidade)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      await db.volunteerApplication.deleteMany({
        where: { opportunityId: request.params.id, userId: p.userId },
      });
      return reply.status(204).send(null);
    },
  );

  // ───────────────────────── Gestão (volunteer:manage, no seu território) ─────────────────────────

  const adminSchema = (summary: string) => ({
    tags: ['voluntariado'],
    summary,
    params: idParamsSchema,
    response: { 200: adminOpportunitySchema, ...errors },
  });

  app.get(
    '/admin/volunteering/opportunities',
    {
      config: { access: { permission: 'volunteer:manage' } },
      schema: {
        tags: ['voluntariado'],
        summary: 'Oportunidades que posso gerir (o meu território), mais recentes primeiro',
        querystring: adminOpportunityListQuerySchema,
        response: { 200: adminOpportunityPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const scope = manageScope(p);
      if (!scope) throw new ApiHttpError('FORBIDDEN');
      const { status, limit, cursor } = request.query;
      const rows = await db.volunteerOpportunity.findMany({
        where: { AND: [scope, status ? { status } : {}, afterCursorBy('updatedAt', cursor)] },
        select: opportunitySelect,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginateBy(rows, limit, (r) => r.updatedAt);
      reply.header('cache-control', 'private, no-store');
      return { data: await Promise.all(page.map(toAdmin)), nextCursor };
    },
  );

  app.get(
    '/admin/volunteering/opportunities/:id',
    {
      config: { access: { permission: 'volunteer:manage' } },
      schema: adminSchema('Uma oportunidade (fora do meu território: 404)'),
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      reply.header('cache-control', 'private, no-store');
      return toAdmin(await loadManaged(p, request.params.id));
    },
  );

  app.post(
    '/admin/volunteering/opportunities',
    {
      config: { access: { permission: 'volunteer:manage' } },
      schema: {
        tags: ['voluntariado'],
        summary: 'Criar em rascunho (no meu território; nacional só a equipa nacional)',
        body: opportunityCreateSchema,
        response: { 201: adminOpportunitySchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { municipality, startsOn, endsOn, spots, ...rest } = request.body;
      const municipalityId = await placeFor(p, municipality);
      const slug = await uniqueSlug(
        slugify(rest.title),
        async (s) => (await db.volunteerOpportunity.count({ where: { slug: s } })) > 0,
      );
      const id = await db.$transaction(async (tx) => {
        const row = await tx.volunteerOpportunity.create({
          data: {
            ...rest,
            slug,
            municipalityId,
            spots: spots ?? null,
            startsOn: startsOn ? new Date(startsOn) : null,
            endsOn: endsOn ? new Date(endsOn) : null,
            createdById: p.userId,
            isDemo,
          },
          select: { id: true, title: true },
        });
        await audit(tx, request, p.userId, 'volunteer_opportunity.create', row.id, {
          title: row.title,
        });
        return row.id;
      });
      return reply.status(201).send(await toAdmin(await loadManaged(p, id)));
    },
  );

  app.patch(
    '/admin/volunteering/opportunities/:id',
    {
      config: { access: { permission: 'volunteer:manage' } },
      schema: {
        ...adminSchema('Editar (rascunho, aberta ou fechada)'),
        body: opportunityUpdateSchema,
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await loadManaged(p, request.params.id);
      const { municipality, startsOn, endsOn, ...rest } = request.body;
      const municipalityId =
        municipality !== undefined ? await placeFor(p, municipality) : undefined;
      const nextStart = startsOn !== undefined ? startsOn : day(before.startsOn);
      const nextEnd = endsOn !== undefined ? endsOn : day(before.endsOn);
      if (nextStart && nextEnd && nextEnd < nextStart) {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.endsOn', issue: 'invalid' }]);
      }
      await db.$transaction(async (tx) => {
        await tx.volunteerOpportunity.update({
          where: { id: before.id },
          data: {
            ...sentFields(rest),
            ...(municipalityId !== undefined && { municipalityId }),
            ...(startsOn !== undefined && { startsOn: startsOn ? new Date(startsOn) : null }),
            ...(endsOn !== undefined && { endsOn: endsOn ? new Date(endsOn) : null }),
          },
        });
        await audit(tx, request, p.userId, 'volunteer_opportunity.update', before.id, {
          fields: Object.keys(request.body),
        });
      });
      return toAdmin(await loadManaged(p, before.id));
    },
  );

  for (const [action, from, to] of [
    ['open', ['draft', 'closed'], 'open'],
    ['close', ['open'], 'closed'],
  ] as const) {
    app.post(
      `/admin/volunteering/opportunities/:id/${action}`,
      {
        config: { access: { permission: 'volunteer:manage' } },
        schema: adminSchema(
          action === 'open'
            ? 'Abrir a candidaturas (publicar ou reabrir)'
            : 'Fechar as candidaturas',
        ),
      },
      async (request) => {
        const p = requirePrincipal(request);
        const before = await loadManaged(p, request.params.id);
        if (!(from as readonly string[]).includes(before.status)) throw conflict(before.status);
        const now = new Date();
        await db.$transaction(async (tx) => {
          await tx.volunteerOpportunity.update({
            where: { id: before.id },
            data:
              to === 'open'
                ? { status: 'open', publishedAt: before.publishedAt ?? now, closedAt: null }
                : { status: 'closed', closedAt: now },
          });
          await audit(tx, request, p.userId, `volunteer_opportunity.${action}`, before.id, {
            status: to,
          });
        });
        return toAdmin(await loadManaged(p, before.id));
      },
    );
  }

  app.delete(
    '/admin/volunteering/opportunities/:id',
    {
      config: { access: { permission: 'volunteer:manage' } },
      schema: {
        tags: ['voluntariado'],
        summary: 'Apagar um rascunho (publicada: CONFLICT `locked`; fecha-se em vez disso)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const before = await loadManaged(p, request.params.id);
      if (before.status !== 'draft') throw conflict('locked');
      await db.$transaction(async (tx) => {
        await tx.volunteerOpportunity.delete({ where: { id: before.id } });
        await audit(tx, request, p.userId, 'volunteer_opportunity.delete', before.id, null);
      });
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/admin/volunteering/opportunities/:id/applications',
    {
      config: { access: { permission: 'volunteer:manage' } },
      schema: {
        tags: ['voluntariado'],
        summary:
          'Candidaturas: só o que cada pessoa aceitou partilhar (nome, email, concelho); ver fica na auditoria',
        params: idParamsSchema,
        response: { 200: adminApplicationListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const row = await loadManaged(p, request.params.id);
      const rows = await db.volunteerApplication.findMany({
        where: { opportunityId: row.id },
        select: {
          id: true,
          userId: true,
          status: true,
          message: true,
          createdAt: true,
          decidedAt: true,
          user: {
            select: {
              profile: { select: { displayName: true } },
              volunteer: {
                select: { diasporaCountry: true, municipality: { select: { name: true } } },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
        take: 500,
      });
      // O email vive no fornecedor de autenticação (auth.users), nunca nas nossas tabelas.
      const ids = rows.map((r) => r.userId);
      const emails =
        ids.length === 0
          ? []
          : await db.$queryRaw<{ id: string; email: string | null }[]>`
              select id::text as id, email from auth.users where id = any(${ids}::uuid[])`;
      const emailOf = new Map(emails.map((e) => [e.id, e.email]));
      await db.$transaction((tx) =>
        audit(tx, request, p.userId, 'volunteer_opportunity.applications', row.id, null),
      );
      reply.header('cache-control', 'private, no-store');
      return {
        data: rows.map((r) => ({
          id: r.id,
          displayName: r.user.profile?.displayName ?? null,
          email: emailOf.get(r.userId) ?? null,
          municipality: r.user.volunteer?.municipality?.name ?? null,
          diasporaCountry: r.user.volunteer?.diasporaCountry ?? null,
          message: r.message,
          status: r.status,
          createdAt: r.createdAt.toISOString(),
          decidedAt: r.decidedAt?.toISOString() ?? null,
        })),
      };
    },
  );

  for (const action of ['accept', 'decline'] as const) {
    app.post(
      `/admin/volunteering/applications/:id/${action}`,
      {
        config: { access: { permission: 'volunteer:manage' } },
        schema: {
          tags: ['voluntariado'],
          summary:
            action === 'accept'
              ? 'Aceitar uma candidatura (avisa)'
              : 'Recusar uma candidatura (avisa)',
          params: idParamsSchema,
          response: { 204: z.null(), ...errors },
        },
      },
      async (request, reply) => {
        const p = requirePrincipal(request);
        const application = await db.volunteerApplication.findUnique({
          where: { id: request.params.id },
          select: { id: true, userId: true, opportunityId: true },
        });
        if (!application) throw new ApiHttpError('NOT_FOUND');
        const row = await loadManaged(p, application.opportunityId);
        const status = action === 'accept' ? 'accepted' : 'declined';
        await db.$transaction(async (tx) => {
          await tx.volunteerApplication.update({
            where: { id: application.id },
            data: { status, decidedAt: new Date() },
          });
          await tx.auditLog.create({
            data: {
              actorId: p.userId,
              action: `volunteer_application.${action}`,
              entityType: 'volunteer_application',
              entityId: application.id,
              after: { status },
              requestId: request.id,
            },
          });
        });
        await notifier.notify([
          {
            userId: application.userId,
            type: action === 'accept' ? 'volunteer.accepted' : 'volunteer.declined',
            data: { opportunitySlug: row.slug, opportunityTitle: row.title },
          },
        ]);
        return reply.status(204).send(null);
      },
    );
  }

  app.post(
    '/admin/volunteering/opportunities/:id/notify-matches',
    {
      config: { access: { permission: 'volunteer:manage' } },
      schema: {
        tags: ['voluntariado'],
        summary:
          'Avisar os voluntários compatíveis (uma vez; só quem aceita sugestões). Devolve quantos, nunca quem',
        params: idParamsSchema,
        response: { 200: notifyMatchesResultSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const row = await loadManaged(p, request.params.id);
      if (row.status !== 'open') throw conflict('not_open');
      if (row.notifiedAt) throw conflict('already_notified');
      // Marca primeiro (dois pedidos ao mesmo tempo não avisam duas vezes).
      const { count } = await db.volunteerOpportunity.updateMany({
        where: { id: row.id, notifiedAt: null },
        data: { notifiedAt: new Date() },
      });
      if (count === 0) throw conflict('already_notified');
      const volunteers = await db.volunteer.findMany({
        where: {
          suggestions: true,
          userId: { not: p.userId },
          user: { status: 'active', volunteerApplications: { none: { opportunityId: row.id } } },
        },
        select: { userId: true, ...volunteerSelect },
      });
      const opportunity = { ...row, regionId: row.municipality?.regionId ?? null };
      const targets = volunteers
        .filter((v) =>
          matchScore({ ...v, regionId: v.municipality?.regionId ?? null }, opportunity),
        )
        .slice(0, NOTIFY_MAX);
      await notifier.notify(
        targets.map((v) => ({
          userId: v.userId,
          type: 'volunteer.match' as const,
          data: { opportunitySlug: row.slug, opportunityTitle: row.title },
        })),
      );
      await db.$transaction((tx) =>
        audit(tx, request, p.userId, 'volunteer_opportunity.notify', row.id, {
          notified: targets.length,
        }),
      );
      return { notified: targets.length };
    },
  );
};
