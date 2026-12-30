import type { Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  adminEventListQuerySchema,
  adminEventPageSchema,
  adminEventSchema,
  apiErrorSchema,
  EVENT_MAX_DURATION_MS,
  eventAttendeePageSchema,
  eventCancelSchema,
  eventCreateSchema,
  eventListQuerySchema,
  eventPageSchema,
  eventParamsSchema,
  eventRegistrationSchema,
  eventSchema,
  eventUpdateSchema,
  idParamsSchema,
  myEventListQuerySchema,
  organizationItemParamsSchema,
  organizationParamsSchema,
  paginationQuerySchema,
  type AdminEvent,
  type AgendaEvent,
  type EventRegistrationState,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { slugify, uniqueSlug } from '../../cms/slug.ts';
import { decodeCursor, encodeCursor } from '../../lib/cursor.ts';
import { ApiHttpError, type ErrorDetail } from '../../lib/errors.ts';
import { eventIcs } from '../../lib/ics.ts';
import {
  audiencesFor,
  ensureWritable,
  linksOf,
  managedOwner,
  ownerVisibleWhere,
  PLATFORM,
  platformIssues,
  verifiedOrganization,
  visibleTo,
  type Link,
  type Owner,
} from '../../lib/participation.ts';
import type { Notifier } from '../../notifications/notifier.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';
import { webPath } from '@republica/deep-links';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
};

const select = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  description: true,
  format: true,
  startsAt: true,
  endsAt: true,
  timeZone: true,
  venue: true,
  address: true,
  municipalityId: true,
  streamUrl: true,
  capacity: true,
  audience: true,
  visibility: true,
  registrationClosesAt: true,
  status: true,
  cancelReason: true,
  cancelledAt: true,
  isDemo: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  municipality: { select: { slug: true, name: true } },
  organizationId: true,
  organization: { select: { slug: true, name: true } },
  _count: { select: { registrations: true } },
} as const satisfies Prisma.EventSelect;
type Row = Prisma.EventGetPayload<{ select: typeof select }>;

/** Quem pede está no público do evento (qualquer conta, simpatizantes ou filiados)? */
const inAudience = (row: Pick<Row, 'audience'>, principal: Principal | null, link?: Link) =>
  audiencesFor(principal, link).includes(row.audience);
const conflict = (issue: string) => new ApiHttpError('CONFLICT', [{ path: 'event', issue }]);

/** Situação das inscrições pela hora do servidor (sem tarefas agendadas). */
function registrationState(row: Row, now: Date): EventRegistrationState {
  if (row.status === 'cancelled') return 'cancelled';
  if (row.endsAt <= now) return 'ended';
  if ((row.registrationClosesAt ?? row.startsAt) <= now) return 'closed';
  if (row.capacity !== null && row._count.registrations >= row.capacity) return 'full';
  return 'open';
}

const spotsLeft = (row: Row) =>
  row.capacity === null ? null : Math.max(0, row.capacity - row._count.registrations);

/** Campos públicos (iguais no painel). */
function base(row: Row, now: Date) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    description: row.description,
    format: row.format,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    timeZone: row.timeZone,
    venue: row.venue,
    address: row.address,
    municipality: row.municipality,
    streamUrl: row.streamUrl,
    capacity: row.capacity,
    registered: row._count.registrations,
    spotsLeft: spotsLeft(row),
    organization: row.organization,
    audience: row.audience,
    visibility: row.visibility,
    registrationClosesAt: row.registrationClosesAt?.toISOString() ?? null,
    registration: registrationState(row, now),
    cancelReason: row.cancelReason,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    isDemo: row.isDemo,
  };
}

/**
 * Na agenda: publicados e cancelados (o aviso fica visível), nunca rascunhos; só os da
 * plataforma e os das organizações verificadas.
 */
const publicWhere = {
  status: { in: ['published', 'cancelled'] },
  publishedAt: { not: null },
  ...ownerVisibleWhere,
} as const satisfies Prisma.EventWhereInput;

/** Cursor por data de início: crescente nos que vêm aí, decrescente nos que passaram. */
function afterStart(cursor: string | undefined, ascending: boolean): Prisma.EventWhereInput {
  if (!cursor) return {};
  const { publishedAt: at, id } = decodeCursor(cursor);
  const op = ascending ? 'gt' : 'lt';
  return { OR: [{ startsAt: { [op]: at } }, { startsAt: at, id: { [op]: id } }] };
}
function pageByStart(rows: Row[], limit: number) {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last ? encodeCursor({ publishedAt: last.startsAt, id: last.id }) : null;
  return { page, nextCursor };
}

/** Os campos que mudam a deslocação de quem vai: avisa-se quem está inscrito. */
const LOGISTICS = ['startsAt', 'endsAt', 'timeZone', 'format', 'venue', 'address', 'streamUrl'];

const auditView = (row: Row) => ({
  organizationId: row.organizationId,
  title: row.title,
  status: row.status,
  format: row.format,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
  timeZone: row.timeZone,
  venue: row.venue,
  address: row.address,
  municipalityId: row.municipalityId,
  streamUrl: row.streamUrl,
  capacity: row.capacity,
  audience: row.audience,
  visibility: row.visibility,
  registrationClosesAt: row.registrationClosesAt?.toISOString() ?? null,
});

/**
 * Eventos e agenda (entrega 2.9). Quem gere cria (`event:manage`, no painel); qualquer conta
 * se inscreve (`event:register`), dentro do público do evento. A capacidade é garantida com
 * um bloqueio da linha do evento durante a inscrição. Mudar a hora ou o local de um evento
 * publicado, ou cancelá-lo, avisa quem se inscreveu.
 *
 * Dono (3B.8a, como as sondagens): a plataforma (abertos a qualquer conta e públicos, geridos
 * no painel da plataforma) ou uma organização (geridos no painel dela, pela direção e pelos
 * editores), que escolhe quem se inscreve (filiados, filiados e simpatizantes, ou qualquer
 * conta) e quem o vê (público, ou só quem se pode inscrever: os outros recebem 404).
 */
export const eventRoutes: FastifyPluginAsyncZod<{
  db: Database;
  notifier: Notifier;
  isDemo: boolean;
  publicWebUrl: string;
}> = async (app, { db, notifier, isDemo, publicWebUrl }) => {
  async function present(rows: Row[], principal: Principal | null, now: Date) {
    const mine = principal
      ? new Set(
          (
            await db.eventRegistration.findMany({
              where: { userId: principal.userId, eventId: { in: rows.map((r) => r.id) } },
              select: { eventId: true },
            })
          ).map((r) => r.eventId),
        )
      : new Set<string>();
    const links = principal
      ? await linksOf(
          db,
          principal.userId,
          rows.map((r) => r.organizationId),
        )
      : new Map<string, Link>();
    return rows.map((row): AgendaEvent => {
      const reason = principal && !inAudience(row, principal, links.get(row.organizationId ?? ''));
      return {
        ...base(row, now),
        status: row.status === 'cancelled' ? 'cancelled' : 'published',
        me: principal
          ? {
              registered: mine.has(row.id),
              eligible: !reason,
              reason: reason ? 'members_only' : null,
            }
          : null,
      };
    });
  }

  const toAdmin = (row: Row, now: Date): AdminEvent => ({
    ...base(row, now),
    status: row.status,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

  /** Um evento da agenda que quem pede pode ver (internos fora do público: 404). */
  async function findVisible(
    where: { slug: string } | { id: string },
    principal: Principal | null,
  ) {
    const row = await db.event.findFirst({ where: { ...where, ...publicWhere }, select });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    const link = principal
      ? (await linksOf(db, principal.userId, [row.organizationId])).get(row.organizationId ?? '')
      : undefined;
    if (row.visibility === 'internal' && !inAudience(row, principal, link)) {
      throw new ApiHttpError('NOT_FOUND');
    }
    return { row, link };
  }

  async function loadAny(id: string) {
    const row = await db.event.findUnique({ where: { id }, select });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  /** Um evento do dono (o de outro dono não existe aqui: 404). */
  async function load(id: string, owner: Owner) {
    const row = await db.event.findFirst({
      where: { id, organizationId: owner.organizationId },
      select,
    });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  const setCache = (request: FastifyRequest, reply: { header(k: string, v: string): unknown }) => {
    if (request.principal) {
      reply.header('cache-control', 'private, no-store');
    } else {
      reply.header('cache-control', 'public, max-age=15');
      reply.header('vary', 'Authorization');
    }
  };

  async function audit(
    tx: Prisma.TransactionClient,
    request: FastifyRequest,
    actorId: string,
    action: string,
    entityId: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
  ) {
    await tx.auditLog.create({
      data: {
        actorId,
        action,
        entityType: 'event',
        entityId,
        ...(before && { before: before as Prisma.InputJsonValue }),
        ...(after && { after: after as Prisma.InputJsonValue }),
        requestId: request.id,
      },
    });
  }

  /** Avisa quem está inscrito (nunca falha a ação principal). */
  async function notifyRegistrants(
    row: Row,
    type: 'event.updated' | 'event.cancelled',
    note?: string,
  ) {
    const registrations = await db.eventRegistration.findMany({
      where: { eventId: row.id },
      select: { userId: true },
    });
    await notifier.notify(
      registrations.map((r) => ({
        userId: r.userId,
        type,
        data: {
          eventSlug: row.slug,
          eventTitle: row.title,
          ...(row.organization && {
            organizationSlug: row.organization.slug,
            organizationName: row.organization.name,
          }),
          ...(note && { note }),
        },
      })),
    );
  }

  /** O concelho vem por slug e passa a id (undefined: não enviado; null: retirado). */
  async function municipalityId(slug: string | null | undefined) {
    if (slug === undefined) return undefined;
    if (slug === null) return null;
    const m = await db.municipality.findUnique({ where: { slug }, select: { id: true } });
    if (!m) {
      throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.municipality', issue: 'invalid' }]);
    }
    return m.id;
  }

  /** Regras sobre o evento inteiro (o que veio junto com o que já estava). */
  function checkWhole(v: {
    format: string;
    venue: string | null;
    startsAt: Date;
    endsAt: Date;
    registrationClosesAt: Date | null;
  }) {
    const issues: ErrorDetail[] = [];
    const duration = v.endsAt.getTime() - v.startsAt.getTime();
    if (duration <= 0) issues.push({ path: 'body.endsAt', issue: 'before_start' });
    else if (duration > EVENT_MAX_DURATION_MS) {
      issues.push({ path: 'body.endsAt', issue: 'too_long' });
    }
    if (v.registrationClosesAt && v.registrationClosesAt > v.endsAt) {
      issues.push({ path: 'body.registrationClosesAt', issue: 'after_end' });
    }
    if (v.format !== 'online' && !v.venue) issues.push({ path: 'body.venue', issue: 'required' });
    if (issues.length > 0) throw new ApiHttpError('VALIDATION_ERROR', issues);
  }

  // ───────────────────────── Público ─────────────────────────

  app.get(
    '/events',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['agenda'],
        summary:
          'Agenda: os que vêm aí (por data de início) ou os que passaram (mais recentes primeiro); os da plataforma ou, com `organization`, os de uma organização',
        querystring: eventListQuerySchema,
        response: { 200: eventPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { when, municipality, organization, limit, cursor } = request.query;
      const principal = request.principal;
      const now = new Date();
      const upcoming = when === 'upcoming';
      const org = organization ? await verifiedOrganization(db, organization) : null;
      // Internos: só os de que quem pede faz parte.
      const audiences = org
        ? audiencesFor(
            principal,
            principal ? (await linksOf(db, principal.userId, [org.id])).get(org.id) : undefined,
          )
        : [];
      const rows = await db.event.findMany({
        where: {
          AND: [
            publicWhere,
            { organizationId: org?.id ?? null },
            org ? visibleTo(audiences) : {},
            { endsAt: upcoming ? { gt: now } : { lte: now } },
            municipality ? { municipality: { slug: municipality } } : {},
            afterStart(cursor, upcoming),
          ],
        },
        select,
        orderBy: upcoming
          ? [{ startsAt: 'asc' }, { id: 'asc' }]
          : [{ startsAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = pageByStart(rows, limit);
      setCache(request, reply);
      return { data: await present(page, principal, now), nextCursor };
    },
  );

  app.get(
    '/events/:slug',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['agenda'],
        summary: 'Um evento da agenda (cancelado: com o motivo; internos fora do público: 404)',
        params: eventParamsSchema,
        response: { 200: eventSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { row } = await findVisible({ slug: request.params.slug }, request.principal);
      setCache(request, reply);
      const [event] = await present([row], request.principal, new Date());
      return event as AgendaEvent;
    },
  );

  app.get(
    '/events/:slug/calendar.ics',
    {
      config: { access: 'public' },
      schema: {
        tags: ['agenda'],
        summary: 'O evento em formato de calendário (iCalendar), com lembretes (só os públicos)',
        // text/calendar (não JSON): sem esquema de resposta; os erros seguem o formato comum.
        params: eventParamsSchema,
      },
    },
    async (request, reply) => {
      // Sem sessão (é o calendário de cada um que o pede): os internos não estão aqui.
      const { row } = await findVisible({ slug: request.params.slug }, null);
      const location = [row.venue, row.address, row.municipality?.name].filter(Boolean).join(', ');
      const url = `${publicWebUrl}${webPath({ kind: 'event', slug: row.slug })}`;
      reply
        .header('cache-control', 'public, max-age=60')
        .header('content-disposition', `attachment; filename="${row.slug}.ics"`)
        .type('text/calendar; charset=utf-8');
      return eventIcs({
        uid: `${row.id}@republica`,
        title: row.title,
        description: [row.summary, url].filter(Boolean).join('\n\n'),
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        location: location || row.streamUrl,
        url,
        cancelled: row.status === 'cancelled',
        updatedAt: row.updatedAt,
      });
    },
  );

  // ───────────────────────── Inscrições ─────────────────────────

  app.get(
    '/me/events',
    {
      config: { access: 'authenticated' },
      schema: {
        tags: ['agenda'],
        summary: 'Os eventos em que me inscrevi (os que vêm aí ou os que passaram)',
        querystring: myEventListQuerySchema,
        response: { 200: eventPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { when, limit, cursor } = request.query;
      const now = new Date();
      const upcoming = when === 'upcoming';
      const rows = await db.event.findMany({
        where: {
          AND: [
            publicWhere,
            { registrations: { some: { userId: p.userId } } },
            { endsAt: upcoming ? { gt: now } : { lte: now } },
            afterStart(cursor, upcoming),
          ],
        },
        select,
        orderBy: upcoming
          ? [{ startsAt: 'asc' }, { id: 'asc' }]
          : [{ startsAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = pageByStart(rows, limit);
      reply.header('cache-control', 'private, no-store');
      return { data: await present(page, p, now), nextCursor };
    },
  );

  app.put(
    '/me/events/:id/registration',
    {
      config: {
        access: { permission: 'event:register' },
        rateLimit: { max: 30, timeWindow: '1 minute' },
      },
      schema: {
        tags: ['agenda'],
        summary:
          'Inscrever-me (idempotente; CONFLICT `full`, `closed`, `ended` ou `cancelled`; FORBIDDEN `members_only` fora do público)',
        params: idParamsSchema,
        response: { 200: eventRegistrationSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const id = request.params.id;
      // Quem pode ver o evento (internos: 404) e se está no público dele.
      const { row: visible, link } = await findVisible({ id }, p);
      const eligible = inAudience(visible, p, link);
      return db.$transaction(async (tx) => {
        // Bloqueia a linha do evento: duas inscrições ao mesmo tempo não passam a capacidade.
        await tx.$queryRaw`SELECT id FROM events WHERE id = ${id}::uuid FOR UPDATE`;
        const row = await tx.event.findFirst({ where: { id, ...publicWhere }, select });
        if (!row) throw new ApiHttpError('NOT_FOUND');
        const already = await tx.eventRegistration.count({
          where: { eventId: id, userId: p.userId },
        });
        if (already === 0) {
          if (!eligible) {
            throw new ApiHttpError('FORBIDDEN', [{ path: 'event', issue: 'members_only' }]);
          }
          const state = registrationState(row, new Date());
          if (state !== 'open') throw conflict(state);
          await tx.eventRegistration.create({ data: { eventId: id, userId: p.userId } });
        }
        const registeredCount = row._count.registrations + (already === 0 ? 1 : 0);
        return {
          registered: true,
          registeredCount,
          spotsLeft: row.capacity === null ? null : Math.max(0, row.capacity - registeredCount),
        };
      });
    },
  );

  app.delete(
    '/me/events/:id/registration',
    {
      config: { access: { permission: 'event:register' } },
      schema: {
        tags: ['agenda'],
        summary: 'Cancelar a minha inscrição (o lugar fica livre)',
        params: idParamsSchema,
        response: { 200: eventRegistrationSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const row = await db.event.findFirst({
        where: { id: request.params.id, ...publicWhere },
        select: { id: true },
      });
      if (!row) throw new ApiHttpError('NOT_FOUND');
      await db.eventRegistration.deleteMany({ where: { eventId: row.id, userId: p.userId } });
      const after = await loadAny(row.id);
      return {
        registered: false,
        registeredCount: after._count.registrations,
        spotsLeft: spotsLeft(after),
      };
    },
  );

  // ─────────── Gestão (event:manage): painel da plataforma e painel de cada organização ───────────

  /** Os da plataforma são para qualquer conta e públicos. */
  function ensurePlatformRules(owner: Owner, v: Pick<Row, 'audience' | 'visibility'>) {
    const issues = platformIssues(owner, v);
    if (issues.length > 0) throw new ApiHttpError('VALIDATION_ERROR', issues);
  }

  /**
   * As mesmas rotas em dois sítios: o painel da plataforma (`/admin/events`, papéis da
   * plataforma) e o painel de cada organização (`/console/organizations/:slug/events`, a
   * direção e os editores dela). Cada uma só vê e muda os eventos do seu dono.
   */
  const surfaces = [
    {
      base: '/admin/events',
      access: { permission: 'event:manage' } as const,
      listParams: z.object({}),
      itemParams: idParamsSchema,
      owner: async (): Promise<Owner> => PLATFORM,
    },
    {
      base: '/console/organizations/:slug/events',
      access: 'authenticated' as const,
      listParams: organizationParamsSchema,
      itemParams: organizationItemParamsSchema,
      owner: (request: FastifyRequest) =>
        managedOwner(
          db,
          requirePrincipal(request),
          (request.params as { slug: string }).slug,
          'event:manage',
        ),
    },
  ];

  for (const surface of surfaces) {
    const { base, access, listParams, itemParams } = surface;
    const adminSchema = (summary: string) => ({
      tags: ['agenda'],
      summary,
      params: itemParams,
      response: { 200: adminEventSchema, ...errors },
    });

    app.get(
      base,
      {
        config: { access },
        schema: {
          tags: ['agenda'],
          summary: 'Eventos no painel (rascunhos, publicados e cancelados), mais recentes primeiro',
          params: listParams,
          querystring: adminEventListQuerySchema,
          response: { 200: adminEventPageSchema, ...errors },
        },
      },
      async (request, reply) => {
        const owner = await surface.owner(request);
        const { status, limit, cursor } = request.query;
        const after = cursor ? decodeCursor(cursor) : null;
        const rows = await db.event.findMany({
          where: {
            AND: [
              { organizationId: owner.organizationId },
              status ? { status } : {},
              after
                ? {
                    OR: [
                      { updatedAt: { lt: after.publishedAt } },
                      { updatedAt: after.publishedAt, id: { lt: after.id } },
                    ],
                  }
                : {},
            ],
          },
          select,
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
        });
        const page = rows.slice(0, limit);
        const last = page.at(-1);
        const now = new Date();
        reply.header('cache-control', 'private, no-store');
        return {
          data: page.map((r) => toAdmin(r, now)),
          nextCursor:
            rows.length > limit && last
              ? encodeCursor({ publishedAt: last.updatedAt, id: last.id })
              : null,
        };
      },
    );

    app.get(
      `${base}/:id`,
      { config: { access }, schema: adminSchema('Um evento') },
      async (request, reply) => {
        const owner = await surface.owner(request);
        reply.header('cache-control', 'private, no-store');
        return toAdmin(await load(request.params.id, owner), new Date());
      },
    );

    app.post(
      base,
      {
        config: { access },
        schema: {
          tags: ['agenda'],
          summary: 'Criar um evento em rascunho',
          params: listParams,
          body: eventCreateSchema,
          response: { 201: adminEventSchema, ...errors },
        },
      },
      async (request, reply) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const {
          municipality,
          startsAt,
          endsAt,
          registrationClosesAt,
          summary,
          description,
          ...rest
        } = request.body;
        ensurePlatformRules(owner, rest);
        const slug = await uniqueSlug(
          slugify(rest.title),
          async (s) => (await db.event.count({ where: { slug: s } })) > 0,
        );
        const id = await db.$transaction(async (tx) => {
          const row = await tx.event.create({
            data: {
              ...rest,
              organizationId: owner.organizationId,
              slug,
              summary: summary || null,
              description: description || null,
              venue: rest.venue || null,
              address: rest.address || null,
              streamUrl: rest.streamUrl ?? null,
              capacity: rest.capacity ?? null,
              municipalityId: (await municipalityId(municipality)) ?? null,
              startsAt: new Date(startsAt),
              endsAt: new Date(endsAt),
              registrationClosesAt: registrationClosesAt ? new Date(registrationClosesAt) : null,
              authorId: p.userId,
              isDemo,
            },
            select,
          });
          await audit(tx, request, p.userId, 'event.create', row.id, null, auditView(row));
          return row.id;
        });
        return reply.status(201).send(toAdmin(await load(id, owner), new Date()));
      },
    );

    app.patch(
      `${base}/:id`,
      {
        config: { access },
        schema: {
          ...adminSchema(
            'Editar (rascunho ou publicado; cancelado: CONFLICT `cancelled`). Mudar hora ou local avisa quem se inscreveu',
          ),
          body: eventUpdateSchema,
        },
      },
      async (request) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const before = await load(request.params.id, owner);
        if (before.status === 'cancelled') throw conflict('cancelled');
        const body = request.body;
        ensurePlatformRules(owner, {
          audience: body.audience ?? before.audience,
          visibility: body.visibility ?? before.visibility,
        });
        const next = {
          format: body.format ?? before.format,
          venue: body.venue !== undefined ? body.venue || null : before.venue,
          startsAt: body.startsAt ? new Date(body.startsAt) : before.startsAt,
          endsAt: body.endsAt ? new Date(body.endsAt) : before.endsAt,
          registrationClosesAt:
            body.registrationClosesAt !== undefined
              ? body.registrationClosesAt
                ? new Date(body.registrationClosesAt)
                : null
              : before.registrationClosesAt,
        };
        checkWhole(next);
        if (
          body.capacity !== undefined &&
          body.capacity !== null &&
          body.capacity < before._count.registrations
        ) {
          throw new ApiHttpError('VALIDATION_ERROR', [
            { path: 'body.capacity', issue: 'below_registered' },
          ]);
        }
        const munId = await municipalityId(body.municipality);
        const after = await db.$transaction(async (tx) => {
          const { count } = await tx.event.updateMany({
            where: { id: before.id, status: { not: 'cancelled' } },
            data: {
              ...(body.title !== undefined && { title: body.title }),
              ...(body.summary !== undefined && { summary: body.summary || null }),
              ...(body.description !== undefined && { description: body.description || null }),
              ...(body.format !== undefined && { format: body.format }),
              ...(body.timeZone !== undefined && { timeZone: body.timeZone }),
              ...(body.address !== undefined && { address: body.address || null }),
              ...(body.streamUrl !== undefined && { streamUrl: body.streamUrl }),
              ...(body.capacity !== undefined && { capacity: body.capacity }),
              ...(body.audience !== undefined && { audience: body.audience }),
              ...(body.visibility !== undefined && { visibility: body.visibility }),
              ...(munId !== undefined && { municipalityId: munId }),
              venue: next.venue,
              startsAt: next.startsAt,
              endsAt: next.endsAt,
              registrationClosesAt: next.registrationClosesAt,
            },
          });
          if (count === 0) throw conflict('cancelled');
          const row = await tx.event.findUniqueOrThrow({ where: { id: before.id }, select });
          await audit(
            tx,
            request,
            p.userId,
            'event.update',
            before.id,
            auditView(before),
            auditView(row),
          );
          return row;
        });
        // Publicado e com outra hora ou outro local: quem se inscreveu fica a saber.
        const beforeView = auditView(before) as Record<string, unknown>;
        const afterView = auditView(after) as Record<string, unknown>;
        const moved = LOGISTICS.some((k) => beforeView[k] !== afterView[k]);
        if (after.status === 'published' && moved) await notifyRegistrants(after, 'event.updated');
        return toAdmin(after, new Date());
      },
    );

    app.post(
      `${base}/:id/publish`,
      {
        config: { access },
        schema: adminSchema('Publicar na agenda (só eventos que ainda não começaram)'),
      },
      async (request) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const before = await load(request.params.id, owner);
        if (before.status !== 'draft') throw conflict('already_published');
        const now = new Date();
        if (before.startsAt <= now) {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'startsAt', issue: 'past' }]);
        }
        await db.$transaction(async (tx) => {
          const { count } = await tx.event.updateMany({
            where: { id: before.id, status: 'draft' },
            data: { status: 'published', publishedAt: now },
          });
          if (count === 0) throw conflict('already_published');
          await audit(tx, request, p.userId, 'event.publish', before.id, auditView(before), {
            ...auditView(before),
            status: 'published',
            publishedAt: now.toISOString(),
          });
        });
        return toAdmin(await load(before.id, owner), now);
      },
    );

    app.post(
      `${base}/:id/cancel`,
      {
        config: { access },
        schema: {
          ...adminSchema('Cancelar um evento publicado (fica na agenda com o motivo; avisa)'),
          body: eventCancelSchema,
        },
      },
      async (request) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const before = await load(request.params.id, owner);
        if (before.status === 'draft') throw conflict('draft');
        if (before.status === 'cancelled') throw conflict('cancelled');
        const now = new Date();
        const { reason } = request.body;
        await db.$transaction(async (tx) => {
          const { count } = await tx.event.updateMany({
            where: { id: before.id, status: 'published' },
            data: { status: 'cancelled', cancelledAt: now, cancelReason: reason },
          });
          if (count === 0) throw conflict('cancelled');
          await audit(
            tx,
            request,
            p.userId,
            'event.cancel',
            before.id,
            { status: before.status },
            { status: 'cancelled', reason },
          );
        });
        const after = await load(before.id, owner);
        if (after.endsAt > now) await notifyRegistrants(after, 'event.cancelled', reason);
        return toAdmin(after, now);
      },
    );

    app.delete(
      `${base}/:id`,
      {
        config: { access },
        schema: {
          tags: ['agenda'],
          summary: 'Apagar um rascunho (publicado: CONFLICT `locked`; cancela-se em vez disso)',
          params: itemParams,
          response: { 204: z.null(), ...errors },
        },
      },
      async (request, reply) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const before = await load(request.params.id, owner);
        if (before.status !== 'draft') throw conflict('locked');
        await db.$transaction(async (tx) => {
          const { count } = await tx.event.deleteMany({
            where: { id: before.id, status: 'draft' },
          });
          if (count === 0) throw conflict('locked');
          await audit(tx, request, p.userId, 'event.delete', before.id, auditView(before), null);
        });
        return reply.status(204).send(null);
      },
    );

    app.get(
      `${base}/:id/attendees`,
      {
        config: { access },
        schema: {
          tags: ['agenda'],
          summary: 'Quem se inscreveu (só o nome público e a hora); a consulta fica na auditoria',
          params: itemParams,
          querystring: paginationQuerySchema,
          response: { 200: eventAttendeePageSchema, ...errors },
        },
      },
      async (request, reply) => {
        const owner = await surface.owner(request);
        const p = requirePrincipal(request);
        const row = await load(request.params.id, owner);
        const { limit, cursor } = request.query;
        const after = cursor ? decodeCursor(cursor) : null;
        const rows = await db.eventRegistration.findMany({
          where: {
            eventId: row.id,
            ...(after && {
              OR: [
                { createdAt: { gt: after.publishedAt } },
                { createdAt: after.publishedAt, userId: { gt: after.id } },
              ],
            }),
          },
          select: {
            userId: true,
            createdAt: true,
            user: { select: { profile: { select: { displayName: true } } } },
          },
          orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
          take: limit + 1,
        });
        const page = rows.slice(0, limit);
        const last = page.at(-1);
        // Ver a lista de pessoas inscritas fica registado.
        await db.$transaction((tx) =>
          audit(tx, request, p.userId, 'event.attendees', row.id, null, null),
        );
        reply.header('cache-control', 'private, no-store');
        return {
          data: page.map((r) => ({
            displayName: r.user.profile?.displayName ?? null,
            registeredAt: r.createdAt.toISOString(),
          })),
          nextCursor:
            rows.length > limit && last
              ? encodeCursor({ publishedAt: last.createdAt, id: last.userId })
              : null,
        };
      },
    );
  }
};
