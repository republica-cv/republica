import type { Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  adminPollListQuerySchema,
  adminPollPageSchema,
  adminPollSchema,
  apiErrorSchema,
  idParamsSchema,
  organizationItemParamsSchema,
  organizationParamsSchema,
  POLL_MAX_DURATION_MS,
  POLL_MIN_DURATION_MS,
  pollAnswerSchema,
  pollCreateSchema,
  pollListQuerySchema,
  pollPageSchema,
  pollSchema,
  pollUpdateSchema,
  type AdminPoll,
  type Poll,
  type PollResults,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { afterCursor, afterCursorBy, paginate, paginateBy } from '../../lib/cursor.ts';
import { ApiHttpError } from '../../lib/errors.ts';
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

const select = {
  id: true,
  question: true,
  description: true,
  status: true,
  audience: true,
  visibility: true,
  resultsVisibility: true,
  maxChoices: true,
  closesAt: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  organizationId: true,
  organization: { select: { slug: true, name: true } },
  options: { select: { id: true, label: true }, orderBy: { sortOrder: 'asc' } },
  _count: { select: { participations: true } },
} as const satisfies Prisma.PollSelect;
type Row = Prisma.PollGetPayload<{ select: typeof select }>;

/** Fecha sozinha: depois da data de fecho, está fechada (hora do servidor). */
const isClosed = (row: { closesAt: Date | null }, now: Date) =>
  row.closesAt !== null && row.closesAt <= now;

const conflict = (issue: string) => new ApiHttpError('CONFLICT', [{ path: 'poll', issue }]);

/** Quem pede está no público da sondagem (qualquer conta, simpatizantes ou filiados)? */
const inAudience = (row: Pick<Row, 'audience'>, principal: Principal | null, link?: Link) =>
  audiencesFor(principal, link).includes(row.audience);

/** Respostas por opção das sondagens pedidas, numa só consulta. */
async function countAnswers(db: Database, pollIds: string[]) {
  const counts = new Map<string, number>();
  if (pollIds.length === 0) return counts;
  const groups = await db.pollAnswer.groupBy({
    by: ['optionId'],
    where: { pollId: { in: pollIds } },
    _count: { _all: true },
  });
  for (const g of groups) counts.set(g.optionId, g._count._all);
  return counts;
}

const resultsOf = (row: Row, counts: Map<string, number>): PollResults => ({
  options: row.options.map((o) => ({ optionId: o.id, count: counts.get(o.id) ?? 0 })),
});

/** O que muda no registo de auditoria (nunca respostas nem quem respondeu). */
const auditView = (row: Row) => ({
  organizationId: row.organizationId,
  question: row.question,
  description: row.description,
  status: row.status,
  audience: row.audience,
  visibility: row.visibility,
  resultsVisibility: row.resultsVisibility,
  maxChoices: row.maxChoices,
  closesAt: row.closesAt?.toISOString() ?? null,
  options: row.options.map((o) => o.label),
});

/**
 * Sondagens (nível 2 de voto, docs/voting.md, entrega 2.6). Resultado indicativo.
 *
 * - **Separação participação/resposta:** responder grava "esta pessoa participou" em
 *   `poll_participations` e "esta opção foi escolhida" em `poll_answers`, sem ligação
 *   entre as duas e com a hora arredondada à hora (restrição na BD). Nenhuma rota, registo
 *   ou auditoria junta as duas coisas. Limite honesto: quem tem acesso total à BD poderia
 *   tentar correlacionar (por isso o resultado é só indicativo).
 * - **Uma resposta por pessoa** (restrição única), sem a poder mudar.
 * - **Fecho automático:** aberta até `closesAt`; depois, recusa respostas (também as que
 *   chegam da fila offline) com CONFLICT `closed`.
 * - **Resultados:** por defeito só depois de fechar; com `after_answer`, também para quem
 *   já respondeu. Ninguém vê resultados parciais por ser administrador.
 * - **Dono (3B.7):** a plataforma (abertas a qualquer conta e públicas, geridas no painel da
 *   plataforma) ou uma organização (gerida no painel dela, pela direção e pelos editores),
 *   que escolhe quem responde (filiados, filiados e simpatizantes, ou qualquer conta) e quem
 *   as vê (públicas, ou só quem pode responder: as outras dão 404).
 * - Gestão (`poll:manage`): só rascunhos se editam ou apagam; publicar fixa a pergunta e
 *   as opções; fechar antes do prazo fica na auditoria.
 */
export const pollRoutes: FastifyPluginAsyncZod<{ db: Database; isDemo: boolean }> = async (
  app,
  { db, isDemo },
) => {
  const publishedWhere = (now: Date) =>
    ({
      status: 'published',
      publishedAt: { not: null, lte: now },
      closesAt: { not: null },
      ...ownerVisibleWhere,
    }) as const satisfies Prisma.PollWhereInput;

  /** Sondagens publicadas como quem pede as vê (com a sua situação, se tiver sessão). */
  async function present(rows: Row[], principal: Principal | null, now: Date): Promise<Poll[]> {
    const ids = rows.map((r) => r.id);
    const mine = principal
      ? new Set(
          (
            await db.pollParticipation.findMany({
              where: { userId: principal.userId, pollId: { in: ids } },
              select: { pollId: true },
            })
          ).map((r) => r.pollId),
        )
      : new Set<string>();
    const links = principal
      ? await linksOf(
          db,
          principal.userId,
          rows.map((r) => r.organizationId),
        )
      : new Map<string, Link>();
    const visible = rows.filter(
      (r) => isClosed(r, now) || (r.resultsVisibility === 'after_answer' && mine.has(r.id)),
    );
    const counts = await countAnswers(
      db,
      visible.map((r) => r.id),
    );
    return rows.map((row) => ({
      id: row.id,
      question: row.question,
      description: row.description,
      organization: row.organization,
      audience: row.audience,
      visibility: row.visibility,
      resultsVisibility: row.resultsVisibility,
      maxChoices: row.maxChoices,
      options: row.options,
      phase: isClosed(row, now) ? 'closed' : 'open',
      publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
      closesAt: (row.closesAt ?? now).toISOString(),
      participants: row._count.participations,
      results: visible.includes(row) ? resultsOf(row, counts) : null,
      me: principal
        ? {
            participated: mine.has(row.id),
            eligible: inAudience(row, principal, links.get(row.organizationId ?? '')),
          }
        : null,
    }));
  }

  /** Uma sondagem publicada que quem pede pode ver (internas fora do público: 404). */
  async function findVisible(id: string, principal: Principal | null, now: Date) {
    const row = await db.poll.findFirst({ where: { id, ...publishedWhere(now) }, select });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    const link = principal
      ? (await linksOf(db, principal.userId, [row.organizationId])).get(row.organizationId ?? '')
      : undefined;
    if (row.visibility === 'internal' && !inAudience(row, principal, link)) {
      throw new ApiHttpError('NOT_FOUND');
    }
    return { row, link };
  }

  const setCache = (request: FastifyRequest, reply: { header(k: string, v: string): unknown }) => {
    if (request.principal) {
      reply.header('cache-control', 'private, no-store');
    } else {
      reply.header('cache-control', 'public, max-age=15');
      reply.header('vary', 'Authorization');
    }
  };

  // ───────────────────────── Público ─────────────────────────

  app.get(
    '/polls',
    {
      // Pública; com sessão diz se já participei e se posso participar.
      config: { access: 'optional' },
      schema: {
        tags: ['sondagens'],
        summary:
          'Sondagens abertas ou fechadas (mais recentes primeiro): as da plataforma ou, com `organization`, as de uma organização',
        querystring: pollListQuerySchema,
        response: { 200: pollPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { phase, organization, limit, cursor } = request.query;
      const principal = request.principal;
      const now = new Date();
      const org = organization ? await verifiedOrganization(db, organization) : null;
      // Internas: só as de que quem pede faz parte.
      const audiences = org
        ? audiencesFor(
            principal,
            principal ? (await linksOf(db, principal.userId, [org.id])).get(org.id) : undefined,
          )
        : [];
      const rows = await db.poll.findMany({
        where: {
          AND: [
            publishedWhere(now),
            { organizationId: org?.id ?? null },
            org ? visibleTo(audiences) : {},
            { closesAt: phase === 'open' ? { gt: now } : { lte: now } },
            afterCursor(cursor),
          ],
        },
        select,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginate(rows, limit);
      setCache(request, reply);
      return { data: await present(page, principal, now), nextCursor };
    },
  );

  app.get(
    '/polls/:id',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['sondagens'],
        summary: 'Uma sondagem publicada (rascunhos e internas fora do público dão 404)',
        params: idParamsSchema,
        response: { 200: pollSchema, ...errors },
      },
    },
    async (request, reply) => {
      const now = new Date();
      const { row } = await findVisible(request.params.id, request.principal, now);
      setCache(request, reply);
      const [poll] = await present([row], request.principal, now);
      return poll;
    },
  );

  app.post(
    '/me/polls/:id/answer',
    {
      config: {
        access: { permission: 'poll:answer' },
        rateLimit: { max: 30, timeWindow: '1 minute' },
      },
      schema: {
        tags: ['sondagens'],
        summary:
          'Responder (uma vez; CONFLICT `already_answered` ou `closed`, FORBIDDEN `members_only` fora do público)',
        params: idParamsSchema,
        body: pollAnswerSchema,
        response: { 200: pollSchema, ...errors },
      },
    },
    async (request, reply) => {
      const principal = requirePrincipal(request);
      const pollId = request.params.id;
      const { optionIds } = request.body;
      const now = new Date();
      const { row, link } = await findVisible(pollId, principal, now);
      if (!inAudience(row, principal, link)) {
        throw new ApiHttpError('FORBIDDEN', [{ path: 'poll', issue: 'members_only' }]);
      }
      await db.$transaction(async (tx) => {
        const poll = await tx.poll.findFirst({
          where: { id: pollId, ...publishedWhere(now) },
          select: { closesAt: true, maxChoices: true, options: { select: { id: true } } },
        });
        if (!poll) throw new ApiHttpError('NOT_FOUND');
        // A fila offline pode entregar respostas atrasadas: depois do fecho, recusa-se.
        if (isClosed(poll, now)) throw conflict('closed');
        const valid = new Set(poll.options.map((o) => o.id));
        if (optionIds.length > poll.maxChoices) {
          throw new ApiHttpError('VALIDATION_ERROR', [
            { path: 'body.optionIds', issue: 'too_many' },
          ]);
        }
        if (!optionIds.every((id) => valid.has(id))) {
          throw new ApiHttpError('VALIDATION_ERROR', [
            { path: 'body.optionIds', issue: 'invalid' },
          ]);
        }
        // Uma por pessoa: com corrida entre dois pedidos, só um insere (ON CONFLICT DO NOTHING).
        const { count } = await tx.pollParticipation.createMany({
          data: [{ pollId, userId: principal.userId }],
          skipDuplicates: true,
        });
        if (count === 0) throw conflict('already_answered');
        // A resposta não leva a pessoa nem a participação (docs/voting.md).
        await tx.pollAnswer.createMany({
          data: optionIds.map((optionId) => ({ pollId, optionId })),
        });
      });
      reply.header('cache-control', 'private, no-store');
      const [poll] = await present(
        [(await findVisible(pollId, principal, now)).row],
        principal,
        now,
      );
      return poll;
    },
  );

  // ─────────── Gestão (poll:manage): painel da plataforma e painel de cada organização ───────────

  async function toAdmin(row: Row, now: Date): Promise<AdminPoll> {
    const closed = row.status === 'published' && isClosed(row, now);
    return {
      id: row.id,
      question: row.question,
      description: row.description,
      status: row.status,
      phase: row.status === 'draft' ? 'draft' : closed ? 'closed' : 'open',
      audience: row.audience,
      visibility: row.visibility,
      resultsVisibility: row.resultsVisibility,
      maxChoices: row.maxChoices,
      options: row.options,
      closesAt: row.closesAt?.toISOString() ?? null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      participants: row._count.participations,
      results: closed ? resultsOf(row, await countAnswers(db, [row.id])) : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Uma sondagem do dono (a de outro dono não existe aqui: 404). */
  async function load(id: string, owner: Owner) {
    const row = await db.poll.findFirst({
      where: { id, organizationId: owner.organizationId },
      select,
    });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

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
        entityType: 'poll',
        entityId,
        ...(before && { before: before as Prisma.InputJsonValue }),
        ...(after && { after: after as Prisma.InputJsonValue }),
        requestId: request.id,
      },
    });
  }

  /** As da plataforma são para qualquer conta e públicas. */
  function ensurePlatformRules(owner: Owner, v: Pick<Row, 'audience' | 'visibility'>) {
    const issues = platformIssues(owner, v);
    if (issues.length > 0) throw new ApiHttpError('VALIDATION_ERROR', issues);
  }

  /**
   * As mesmas rotas em dois sítios: o painel da plataforma (`/admin/polls`, papéis da
   * plataforma) e o painel de cada organização (`/console/organizations/:slug/polls`, a
   * direção e os editores dela). Cada uma só vê e muda as sondagens do seu dono.
   */
  const surfaces = [
    {
      base: '/admin/polls',
      access: { permission: 'poll:manage' } as const,
      listParams: z.object({}),
      itemParams: idParamsSchema,
      owner: async (): Promise<Owner> => PLATFORM,
    },
    {
      base: '/console/organizations/:slug/polls',
      access: 'authenticated' as const,
      listParams: organizationParamsSchema,
      itemParams: organizationItemParamsSchema,
      owner: (request: FastifyRequest) =>
        managedOwner(
          db,
          requirePrincipal(request),
          (request.params as { slug: string }).slug,
          'poll:manage',
        ),
    },
  ];

  for (const surface of surfaces) {
    const { base, access, listParams, itemParams } = surface;
    const adminSchema = (summary: string) => ({
      tags: ['sondagens'],
      summary,
      params: itemParams,
      response: { 200: adminPollSchema, ...errors },
    });

    app.get(
      base,
      {
        config: { access },
        schema: {
          tags: ['sondagens'],
          summary: 'Sondagens no painel (rascunhos, abertas e fechadas), mais recentes primeiro',
          params: listParams,
          querystring: adminPollListQuerySchema,
          response: { 200: adminPollPageSchema, ...errors },
        },
      },
      async (request, reply) => {
        const owner = await surface.owner(request);
        const { phase, limit, cursor } = request.query;
        const now = new Date();
        const byPhase: Prisma.PollWhereInput =
          phase === 'draft'
            ? { status: 'draft' }
            : phase === 'open'
              ? { status: 'published', closesAt: { gt: now } }
              : phase === 'closed'
                ? { status: 'published', closesAt: { lte: now } }
                : {};
        const rows = await db.poll.findMany({
          where: {
            AND: [
              { organizationId: owner.organizationId },
              byPhase,
              afterCursorBy('updatedAt', cursor),
            ],
          },
          select,
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
        });
        const { page, nextCursor } = paginateBy(rows, limit, (r) => r.updatedAt);
        reply.header('cache-control', 'private, no-store');
        return { data: await Promise.all(page.map((r) => toAdmin(r, now))), nextCursor };
      },
    );

    app.get(
      `${base}/:id`,
      { config: { access }, schema: adminSchema('Uma sondagem no painel') },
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
          tags: ['sondagens'],
          summary: 'Criar uma sondagem em rascunho',
          params: listParams,
          body: pollCreateSchema,
          response: { 201: adminPollSchema, ...errors },
        },
      },
      async (request, reply) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const { options, description, closesAt, ...fields } = request.body;
        ensurePlatformRules(owner, fields);
        const id = await db.$transaction(async (tx) => {
          const row = await tx.poll.create({
            data: {
              ...fields,
              organizationId: owner.organizationId,
              description: description || null,
              closesAt: closesAt ? new Date(closesAt) : null,
              authorId: p.userId,
              isDemo,
              options: { create: options.map((label, sortOrder) => ({ label, sortOrder })) },
            },
            select,
          });
          await audit(tx, request, p.userId, 'poll.create', row.id, null, auditView(row));
          return row.id;
        });
        return reply.status(201).send(await toAdmin(await load(id, owner), new Date()));
      },
    );

    app.patch(
      `${base}/:id`,
      {
        config: { access },
        schema: {
          ...adminSchema('Editar um rascunho (publicada: CONFLICT `locked`)'),
          body: pollUpdateSchema,
        },
      },
      async (request) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const before = await load(request.params.id, owner);
        if (before.status !== 'draft') throw conflict('locked');
        const { options, description, closesAt, ...fields } = request.body;
        ensurePlatformRules(owner, {
          audience: fields.audience ?? before.audience,
          visibility: fields.visibility ?? before.visibility,
        });
        const maxChoices = fields.maxChoices ?? before.maxChoices;
        if (maxChoices > (options?.length ?? before.options.length)) {
          throw new ApiHttpError('VALIDATION_ERROR', [
            { path: 'body.maxChoices', issue: 'too_many' },
          ]);
        }
        await db.$transaction(async (tx) => {
          // Condição no próprio UPDATE: se outro pedido a publicou entretanto, não se edita.
          const { count } = await tx.poll.updateMany({
            where: { id: before.id, status: 'draft' },
            data: {
              ...sentFields(fields),
              ...(description !== undefined && { description: description || null }),
              ...(closesAt !== undefined && { closesAt: closesAt ? new Date(closesAt) : null }),
            },
          });
          if (count === 0) throw conflict('locked');
          if (options) {
            await tx.pollOption.deleteMany({ where: { pollId: before.id } });
            await tx.pollOption.createMany({
              data: options.map((label, sortOrder) => ({ pollId: before.id, label, sortOrder })),
            });
          }
          const after = await tx.poll.findUniqueOrThrow({ where: { id: before.id }, select });
          await audit(
            tx,
            request,
            p.userId,
            'poll.update',
            before.id,
            auditView(before),
            auditView(after),
          );
        });
        return toAdmin(await load(before.id, owner), new Date());
      },
    );

    app.post(
      `${base}/:id/publish`,
      {
        config: { access },
        schema: adminSchema(
          'Publicar (abre já; fecha sozinha na data de fecho, entre 1 hora e 1 ano depois)',
        ),
      },
      async (request) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const before = await load(request.params.id, owner);
        if (before.status !== 'draft') throw conflict('already_published');
        const now = new Date();
        if (!before.closesAt) {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'closesAt', issue: 'required' }]);
        }
        const duration = before.closesAt.getTime() - now.getTime();
        if (duration < POLL_MIN_DURATION_MS) {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'closesAt', issue: 'too_soon' }]);
        }
        if (duration > POLL_MAX_DURATION_MS) {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'closesAt', issue: 'too_far' }]);
        }
        await db.$transaction(async (tx) => {
          const { count } = await tx.poll.updateMany({
            where: { id: before.id, status: 'draft', closesAt: before.closesAt },
            data: { status: 'published', publishedAt: now },
          });
          if (count === 0) throw conflict('already_published');
          await audit(tx, request, p.userId, 'poll.publish', before.id, auditView(before), {
            ...auditView(before),
            status: 'published',
            publishedAt: now.toISOString(),
          });
        });
        return toAdmin(await load(before.id, owner), now);
      },
    );

    app.post(
      `${base}/:id/close`,
      {
        config: { access },
        schema: adminSchema('Fechar já, antes da data de fecho (fica na auditoria)'),
      },
      async (request) => {
        const owner = await surface.owner(request);
        ensureWritable(owner);
        const p = requirePrincipal(request);
        const before = await load(request.params.id, owner);
        const now = new Date();
        if (before.status === 'draft') throw conflict('draft');
        if (isClosed(before, now)) throw conflict('closed');
        await db.$transaction(async (tx) => {
          const { count } = await tx.poll.updateMany({
            where: { id: before.id, status: 'published', closesAt: { gt: now } },
            data: { closesAt: now },
          });
          if (count === 0) throw conflict('closed');
          await audit(
            tx,
            request,
            p.userId,
            'poll.close',
            before.id,
            { closesAt: before.closesAt?.toISOString() ?? null },
            { closesAt: now.toISOString() },
          );
        });
        return toAdmin(await load(before.id, owner), now);
      },
    );

    app.delete(
      `${base}/:id`,
      {
        config: { access },
        schema: {
          tags: ['sondagens'],
          summary: 'Apagar um rascunho (publicada: CONFLICT `locked`)',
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
          const { count } = await tx.poll.deleteMany({
            where: { id: before.id, status: 'draft' },
          });
          if (count === 0) throw conflict('locked');
          await audit(tx, request, p.userId, 'poll.delete', before.id, auditView(before), null);
        });
        return reply.status(204).send(null);
      },
    );
  }
};
