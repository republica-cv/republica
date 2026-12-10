import { authorize, SCOPED_ROLES, type Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  adminChapterListSchema,
  adminChapterSchema,
  adminCommunityListSchema,
  adminCommunitySchema,
  adminTerritoryListQuerySchema,
  apiErrorSchema,
  chapterCreateSchema,
  chapterDetailSchema,
  chapterListQuerySchema,
  chapterListSchema,
  chapterUpdateSchema,
  communityCreateSchema,
  communityListQuerySchema,
  communityListSchema,
  communityUpdateSchema,
  DEFAULT_LOCALE,
  idParamsSchema,
  PUBLIC_PROPOSAL_STATUSES,
  slugParamsSchema,
  territorySummarySchema,
  type AdminChapter,
  type AdminCommunity,
  type Chapter,
  type Community,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { slugify, uniqueSlug } from '../../cms/slug.ts';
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

const chapterSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  email: true,
  functions: true,
  municipalityId: true,
  status: true,
  isDemo: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  municipality: {
    select: {
      slug: true,
      name: true,
      regionId: true,
      region: { select: { slug: true, name: true } },
    },
  },
} as const satisfies Prisma.LocalChapterSelect;
type ChapterRow = Prisma.LocalChapterGetPayload<{ select: typeof chapterSelect }>;

const communitySelect = {
  id: true,
  slug: true,
  country: true,
  name: true,
  description: true,
  email: true,
  functions: true,
  status: true,
  isDemo: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.DiasporaCommunitySelect;
type CommunityRow = Prisma.DiasporaCommunityGetPayload<{ select: typeof communitySelect }>;

const conflict = (issue: string) => new ApiHttpError('CONFLICT', [{ path: 'unit', issue }]);

const toChapter = (r: ChapterRow): Chapter => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  description: r.description,
  email: r.email,
  functions: r.functions,
  municipality: { slug: r.municipality.slug, name: r.municipality.name },
  region: r.municipality.region,
  publishedAt: r.publishedAt?.toISOString() ?? null,
  isDemo: r.isDemo,
});
const toAdminChapter = (r: ChapterRow): AdminChapter => ({
  ...toChapter(r),
  status: r.status,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});
const toCommunity = (r: CommunityRow): Community => ({
  id: r.id,
  slug: r.slug,
  country: r.country,
  name: r.name,
  description: r.description,
  email: r.email,
  functions: r.functions,
  publishedAt: r.publishedAt?.toISOString() ?? null,
  isDemo: r.isDemo,
});
const toAdminCommunity = (r: CommunityRow): AdminCommunity => ({
  ...toCommunity(r),
  status: r.status,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

/**
 * Até onde quem gere pode mexer: tudo (equipa nacional) ou só as suas ilhas/concelhos
 * (coordenação regional). null: nada.
 */
function manageScope(
  p: Principal,
): { national: boolean; where: Prisma.LocalChapterWhereInput } | null {
  const regionIds: string[] = [];
  const municipalityIds: string[] = [];
  for (const grant of p.roles) {
    if (!authorize({ ...p, roles: [grant] }, 'territory:manage').allowed) continue;
    if (!SCOPED_ROLES.includes(grant.role)) return { national: true, where: {} };
    if (grant.scopeRegionId) regionIds.push(grant.scopeRegionId);
    if (grant.scopeMunicipalityId) municipalityIds.push(grant.scopeMunicipalityId);
  }
  if (regionIds.length + municipalityIds.length === 0) return null;
  return {
    national: false,
    where: {
      OR: [
        { municipalityId: { in: municipalityIds } },
        { municipality: { regionId: { in: regionIds } } },
      ],
    },
  };
}

/**
 * Território e Diáspora (entrega 3.3, especificação §22–23). Leitura pública só do que
 * está publicado; a equipa e a coordenação regional (`territory:manage`) gerem os
 * núcleos (cada coordenação nas suas ilhas) e a equipa nacional as comunidades da
 * diáspora. Nunca pessoas: só funções e um email genérico.
 */
export const territoryRoutes: FastifyPluginAsyncZod<{ db: Database; isDemo: boolean }> = async (
  app,
  { db, isDemo },
) => {
  async function audit(
    tx: Prisma.TransactionClient,
    request: FastifyRequest,
    actorId: string,
    entityType: 'local_chapter' | 'diaspora_community',
    action: string,
    entityId: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
  ) {
    await tx.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        ...(before && { before: before as Prisma.InputJsonValue }),
        ...(after && { after: after as Prisma.InputJsonValue }),
        requestId: request.id,
      },
    });
  }

  /** O concelho vem por slug; tem de estar no âmbito de quem gere. */
  async function municipalityIn(slug: string, p: Principal) {
    const scope = manageScope(p);
    const m = await db.municipality.findUnique({
      where: { slug },
      select: { id: true, regionId: true },
    });
    if (!m)
      throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.municipality', issue: 'invalid' }]);
    if (!scope) throw new ApiHttpError('FORBIDDEN');
    if (!scope.national) {
      const allowed = p.roles.some(
        (g) =>
          SCOPED_ROLES.includes(g.role) &&
          authorize({ ...p, roles: [g] }, 'territory:manage').allowed &&
          (g.scopeRegionId === m.regionId || g.scopeMunicipalityId === m.id),
      );
      if (!allowed) {
        throw new ApiHttpError('VALIDATION_ERROR', [
          { path: 'body.municipality', issue: 'out_of_scope' },
        ]);
      }
    }
    return m.id;
  }

  async function loadChapter(id: string, p: Principal) {
    const scope = manageScope(p);
    if (!scope) throw new ApiHttpError('FORBIDDEN');
    const row = await db.localChapter.findFirst({
      where: { AND: [{ id }, scope.where] },
      select: chapterSelect,
    });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  /** As comunidades da diáspora são da equipa nacional. */
  function requireNational(p: Principal) {
    if (!manageScope(p)?.national) throw new ApiHttpError('FORBIDDEN');
  }

  async function loadCommunity(id: string) {
    const row = await db.diasporaCommunity.findUnique({ where: { id }, select: communitySelect });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  const unitView = (r: {
    name: string;
    description: string | null;
    email: string | null;
    functions: string[];
    status: string;
  }) => ({
    name: r.name,
    description: r.description,
    email: r.email,
    functions: r.functions,
    status: r.status,
  });

  // ───────────────────────── Público ─────────────────────────

  app.get(
    '/territory/summary',
    {
      config: { access: 'public' },
      schema: {
        tags: ['território'],
        summary: 'Ilhas, concelhos e núcleos publicados; comunidades da diáspora por país',
        response: { 200: territorySummarySchema, ...errors },
      },
    },
    async (_request, reply) => {
      const [regions, chapters, communities] = await Promise.all([
        db.region.findMany({
          orderBy: { sortOrder: 'asc' },
          select: {
            slug: true,
            name: true,
            municipalities: {
              orderBy: { name: 'asc' },
              select: { id: true, slug: true, name: true },
            },
          },
        }),
        db.localChapter.groupBy({
          by: ['municipalityId'],
          where: { status: 'published' },
          _count: { _all: true },
        }),
        db.diasporaCommunity.findMany({
          where: { status: 'published' },
          select: { country: true },
        }),
      ]);
      const count = new Map(chapters.map((c) => [c.municipalityId, c._count._all]));
      reply.header('cache-control', 'public, max-age=60');
      return {
        regions: regions.map((r) => {
          const municipalities = r.municipalities.map((m) => ({
            slug: m.slug,
            name: m.name,
            chapters: count.get(m.id) ?? 0,
          }));
          return {
            slug: r.slug,
            name: r.name,
            chapters: municipalities.reduce((sum, m) => sum + m.chapters, 0),
            municipalities,
          };
        }),
        diaspora: {
          communities: communities.length,
          countries: [...new Set(communities.map((c) => c.country))].sort(),
        },
      };
    },
  );

  app.get(
    '/territory/chapters',
    {
      config: { access: 'public' },
      schema: {
        tags: ['território'],
        summary: 'Núcleos locais publicados (por ilha ou concelho)',
        querystring: chapterListQuerySchema,
        response: { 200: chapterListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { region, municipality } = request.query;
      const rows = await db.localChapter.findMany({
        where: {
          status: 'published',
          // Ilha e concelho juntos: as duas condições (não uma a apagar a outra).
          ...((municipality ?? region) && {
            municipality: {
              ...(municipality && { slug: municipality }),
              ...(region && { region: { slug: region } }),
            },
          }),
        },
        select: chapterSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      });
      reply.header('cache-control', 'public, max-age=60');
      return { data: rows.map(toChapter) };
    },
  );

  app.get(
    '/territory/chapters/:slug',
    {
      config: { access: 'public' },
      schema: {
        tags: ['território'],
        summary: 'Um núcleo com os eventos, propostas e oportunidades do seu concelho',
        params: slugParamsSchema,
        response: { 200: chapterDetailSchema, ...errors },
      },
    },
    async (request, reply) => {
      const row = await db.localChapter.findFirst({
        where: { slug: request.params.slug, status: 'published' },
        select: chapterSelect,
      });
      if (!row) throw new ApiHttpError('NOT_FOUND');
      const now = new Date();
      const [events, proposals, opportunities] = await Promise.all([
        db.event.findMany({
          where: {
            municipalityId: row.municipalityId,
            status: 'published',
            publishedAt: { not: null },
            endsAt: { gt: now },
          },
          select: { slug: true, title: true, startsAt: true, timeZone: true },
          orderBy: { startsAt: 'asc' },
          take: 5,
        }),
        db.proposal.findMany({
          where: {
            municipalityId: row.municipalityId,
            locale: DEFAULT_LOCALE,
            visibility: 'public',
            deletedAt: null,
            publishedAt: { not: null },
            status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
          },
          select: { slug: true, title: true },
          orderBy: { publishedAt: 'desc' },
          take: 5,
        }),
        db.volunteerOpportunity.findMany({
          where: { municipalityId: row.municipalityId, status: 'open', publishedAt: { not: null } },
          select: { slug: true, title: true },
          orderBy: { publishedAt: 'desc' },
          take: 5,
        }),
      ]);
      reply.header('cache-control', 'public, max-age=60');
      return {
        ...toChapter(row),
        events: events.map((e) => ({ ...e, startsAt: e.startsAt.toISOString() })),
        proposals,
        opportunities,
      };
    },
  );

  app.get(
    '/diaspora/communities',
    {
      config: { access: 'public' },
      schema: {
        tags: ['território'],
        summary: 'Comunidades da diáspora publicadas (por país)',
        querystring: communityListQuerySchema,
        response: { 200: communityListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const rows = await db.diasporaCommunity.findMany({
        where: {
          status: 'published',
          ...(request.query.country && { country: request.query.country }),
        },
        select: communitySelect,
        orderBy: [{ country: 'asc' }, { name: 'asc' }],
      });
      reply.header('cache-control', 'public, max-age=60');
      return { data: rows.map(toCommunity) };
    },
  );

  app.get(
    '/diaspora/communities/:slug',
    {
      config: { access: 'public' },
      schema: {
        tags: ['território'],
        summary: 'Uma comunidade da diáspora',
        params: slugParamsSchema,
        response: { 200: communityListSchema.shape.data.element, ...errors },
      },
    },
    async (request, reply) => {
      const row = await db.diasporaCommunity.findFirst({
        where: { slug: request.params.slug, status: 'published' },
        select: communitySelect,
      });
      if (!row) throw new ApiHttpError('NOT_FOUND');
      reply.header('cache-control', 'public, max-age=60');
      return toCommunity(row);
    },
  );

  // ───────────────────────── Gestão: núcleos (territory:manage) ─────────────────────────

  const chapterAdmin = (summaryText: string) => ({
    tags: ['território'],
    summary: summaryText,
    params: idParamsSchema,
    response: { 200: adminChapterSchema, ...errors },
  });

  app.get(
    '/admin/territory/chapters',
    {
      config: { access: { permission: 'territory:manage' } },
      schema: {
        tags: ['território'],
        summary: 'Os núcleos do meu território (todos, para a equipa nacional)',
        querystring: adminTerritoryListQuerySchema,
        response: { 200: adminChapterListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const scope = manageScope(requirePrincipal(request));
      if (!scope) throw new ApiHttpError('FORBIDDEN');
      const rows = await db.localChapter.findMany({
        where: { AND: [scope.where, request.query.status ? { status: request.query.status } : {}] },
        select: chapterSelect,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      });
      reply.header('cache-control', 'private, no-store');
      return { data: rows.map(toAdminChapter) };
    },
  );

  app.get(
    '/admin/territory/chapters/:id',
    { config: { access: { permission: 'territory:manage' } }, schema: chapterAdmin('Um núcleo') },
    async (request, reply) => {
      reply.header('cache-control', 'private, no-store');
      return toAdminChapter(await loadChapter(request.params.id, requirePrincipal(request)));
    },
  );

  app.post(
    '/admin/territory/chapters',
    {
      config: { access: { permission: 'territory:manage' } },
      schema: {
        tags: ['território'],
        summary: 'Criar um núcleo em rascunho (fora do meu território: 400 out_of_scope)',
        body: chapterCreateSchema,
        response: { 201: adminChapterSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { municipality, description, email, ...rest } = request.body;
      const municipalityId = await municipalityIn(municipality, p);
      const slug = await uniqueSlug(
        slugify(rest.name),
        async (s) => (await db.localChapter.count({ where: { slug: s } })) > 0,
      );
      const row = await db.$transaction(async (tx) => {
        const created = await tx.localChapter.create({
          data: {
            ...rest,
            slug,
            municipalityId,
            description: description || null,
            email: email ?? null,
            createdById: p.userId,
            isDemo,
          },
          select: chapterSelect,
        });
        await audit(
          tx,
          request,
          p.userId,
          'local_chapter',
          'chapter.create',
          created.id,
          null,
          unitView(created),
        );
        return created;
      });
      return reply.status(201).send(toAdminChapter(row));
    },
  );

  app.patch(
    '/admin/territory/chapters/:id',
    {
      config: { access: { permission: 'territory:manage' } },
      schema: { ...chapterAdmin('Editar um núcleo do meu território'), body: chapterUpdateSchema },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await loadChapter(request.params.id, p);
      const b = request.body;
      const municipalityId = b.municipality ? await municipalityIn(b.municipality, p) : undefined;
      const after = await db.$transaction(async (tx) => {
        const row = await tx.localChapter.update({
          where: { id: before.id },
          data: {
            ...(b.name !== undefined && { name: b.name }),
            ...(b.description !== undefined && { description: b.description || null }),
            ...(b.email !== undefined && { email: b.email }),
            ...(b.functions !== undefined && { functions: b.functions }),
            ...(municipalityId && { municipalityId }),
          },
          select: chapterSelect,
        });
        await audit(
          tx,
          request,
          p.userId,
          'local_chapter',
          'chapter.update',
          before.id,
          unitView(before),
          unitView(row),
        );
        return row;
      });
      return toAdminChapter(after);
    },
  );

  for (const [action, to, from] of [
    ['publish', 'published', ['draft', 'archived']],
    ['archive', 'archived', ['published']],
  ] as const) {
    app.post(
      `/admin/territory/chapters/:id/${action}`,
      {
        config: { access: { permission: 'territory:manage' } },
        schema: chapterAdmin(action === 'publish' ? 'Publicar um núcleo' : 'Arquivar um núcleo'),
      },
      async (request) => {
        const p = requirePrincipal(request);
        const before = await loadChapter(request.params.id, p);
        if (!(from as readonly string[]).includes(before.status))
          throw conflict(action === 'publish' ? 'already_published' : 'not_published');
        const row = await db.$transaction(async (tx) => {
          const updated = await tx.localChapter.update({
            where: { id: before.id },
            data: {
              status: to,
              ...(to === 'published' && { publishedAt: before.publishedAt ?? new Date() }),
            },
            select: chapterSelect,
          });
          await audit(
            tx,
            request,
            p.userId,
            'local_chapter',
            `chapter.${action}`,
            before.id,
            { status: before.status },
            { status: to },
          );
          return updated;
        });
        return toAdminChapter(row);
      },
    );
  }

  app.delete(
    '/admin/territory/chapters/:id',
    {
      config: { access: { permission: 'territory:manage' } },
      schema: {
        tags: ['território'],
        summary: 'Apagar um rascunho nunca publicado (senão: CONFLICT `locked`; arquiva-se)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const before = await loadChapter(request.params.id, p);
      if (before.status !== 'draft' || before.publishedAt) throw conflict('locked');
      await db.$transaction(async (tx) => {
        await tx.localChapter.delete({ where: { id: before.id } });
        await audit(
          tx,
          request,
          p.userId,
          'local_chapter',
          'chapter.delete',
          before.id,
          unitView(before),
          null,
        );
      });
      return reply.status(204).send(null);
    },
  );

  // ───────────────────────── Gestão: diáspora (equipa nacional) ─────────────────────────

  const communityAdmin = (summaryText: string) => ({
    tags: ['território'],
    summary: summaryText,
    params: idParamsSchema,
    response: { 200: adminCommunitySchema, ...errors },
  });

  app.get(
    '/admin/diaspora/communities',
    {
      config: { access: { permission: 'territory:manage' } },
      schema: {
        tags: ['território'],
        summary: 'Comunidades da diáspora (só a equipa nacional)',
        querystring: adminTerritoryListQuerySchema,
        response: { 200: adminCommunityListSchema, ...errors },
      },
    },
    async (request, reply) => {
      requireNational(requirePrincipal(request));
      const rows = await db.diasporaCommunity.findMany({
        where: request.query.status ? { status: request.query.status } : {},
        select: communitySelect,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      });
      reply.header('cache-control', 'private, no-store');
      return { data: rows.map(toAdminCommunity) };
    },
  );

  app.get(
    '/admin/diaspora/communities/:id',
    {
      config: { access: { permission: 'territory:manage' } },
      schema: communityAdmin('Uma comunidade'),
    },
    async (request, reply) => {
      requireNational(requirePrincipal(request));
      reply.header('cache-control', 'private, no-store');
      return toAdminCommunity(await loadCommunity(request.params.id));
    },
  );

  app.post(
    '/admin/diaspora/communities',
    {
      config: { access: { permission: 'territory:manage' } },
      schema: {
        tags: ['território'],
        summary: 'Criar uma comunidade em rascunho',
        body: communityCreateSchema,
        response: { 201: adminCommunitySchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      requireNational(p);
      const { description, email, ...rest } = request.body;
      const slug = await uniqueSlug(
        slugify(rest.name),
        async (s) => (await db.diasporaCommunity.count({ where: { slug: s } })) > 0,
      );
      const row = await db.$transaction(async (tx) => {
        const created = await tx.diasporaCommunity.create({
          data: {
            ...rest,
            slug,
            description: description || null,
            email: email ?? null,
            createdById: p.userId,
            isDemo,
          },
          select: communitySelect,
        });
        await audit(
          tx,
          request,
          p.userId,
          'diaspora_community',
          'community.create',
          created.id,
          null,
          unitView(created),
        );
        return created;
      });
      return reply.status(201).send(toAdminCommunity(row));
    },
  );

  app.patch(
    '/admin/diaspora/communities/:id',
    {
      config: { access: { permission: 'territory:manage' } },
      schema: { ...communityAdmin('Editar uma comunidade'), body: communityUpdateSchema },
    },
    async (request) => {
      const p = requirePrincipal(request);
      requireNational(p);
      const before = await loadCommunity(request.params.id);
      const b = request.body;
      const after = await db.$transaction(async (tx) => {
        const row = await tx.diasporaCommunity.update({
          where: { id: before.id },
          data: {
            ...(b.name !== undefined && { name: b.name }),
            ...(b.country !== undefined && { country: b.country }),
            ...(b.description !== undefined && { description: b.description || null }),
            ...(b.email !== undefined && { email: b.email }),
            ...(b.functions !== undefined && { functions: b.functions }),
          },
          select: communitySelect,
        });
        await audit(
          tx,
          request,
          p.userId,
          'diaspora_community',
          'community.update',
          before.id,
          unitView(before),
          unitView(row),
        );
        return row;
      });
      return toAdminCommunity(after);
    },
  );

  for (const [action, to, from] of [
    ['publish', 'published', ['draft', 'archived']],
    ['archive', 'archived', ['published']],
  ] as const) {
    app.post(
      `/admin/diaspora/communities/:id/${action}`,
      {
        config: { access: { permission: 'territory:manage' } },
        schema: communityAdmin(
          action === 'publish' ? 'Publicar uma comunidade' : 'Arquivar uma comunidade',
        ),
      },
      async (request) => {
        const p = requirePrincipal(request);
        requireNational(p);
        const before = await loadCommunity(request.params.id);
        if (!(from as readonly string[]).includes(before.status))
          throw conflict(action === 'publish' ? 'already_published' : 'not_published');
        const row = await db.$transaction(async (tx) => {
          const updated = await tx.diasporaCommunity.update({
            where: { id: before.id },
            data: {
              status: to,
              ...(to === 'published' && { publishedAt: before.publishedAt ?? new Date() }),
            },
            select: communitySelect,
          });
          await audit(
            tx,
            request,
            p.userId,
            'diaspora_community',
            `community.${action}`,
            before.id,
            { status: before.status },
            { status: to },
          );
          return updated;
        });
        return toAdminCommunity(row);
      },
    );
  }
};
