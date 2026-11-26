import type { Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  DEBATE_EXCERPT_MAX,
  debateCreateSchema,
  debateListQuerySchema,
  debateModerationItemSchema,
  debateModerationPageSchema,
  debatePageSchema,
  debateParamsSchema,
  debateSchema,
  endorsementStateSchema,
  followStateSchema,
  groupCreateSchema,
  groupListQuerySchema,
  groupModerationItemSchema,
  groupModerationPageSchema,
  groupPageSchema,
  groupParamsSchema,
  groupSchema,
  hideCommentSchema,
  idParamsSchema,
  moderationQuerySchema,
  type Debate,
  type DebateModerationItem,
  type DebateSummary,
  type Group,
  type GroupModerationItem,
  type ReportCategory,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { slugify, uniqueSlug } from '../../cms/slug.ts';
import { afterCursorBy, paginateBy } from '../../lib/cursor.ts';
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

const authorSelect = {
  select: { id: true, status: true, profile: { select: { displayName: true } } },
};

const debateSelect = {
  id: true,
  slug: true,
  title: true,
  body: true,
  status: true,
  hiddenReason: true,
  authorId: true,
  isDemo: true,
  createdAt: true,
  lastActivityAt: true,
  author: authorSelect,
  group: { select: { slug: true, name: true, status: true } },
  _count: {
    select: {
      comments: { where: { status: 'visible' } },
      endorsements: true,
      follows: true,
    },
  },
} as const satisfies Prisma.DebateSelect;
type DebateRow = Prisma.DebateGetPayload<{ select: typeof debateSelect }>;

const groupSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  status: true,
  hiddenReason: true,
  creatorId: true,
  isDemo: true,
  createdAt: true,
  creator: authorSelect,
  _count: { select: { members: true, debates: { where: { status: 'visible' } } } },
} as const satisfies Prisma.GroupSelect;
type GroupRow = Prisma.GroupGetPayload<{ select: typeof groupSelect }>;

/** Primeiras palavras do texto, sem cortar a meio (para as listas). */
function excerpt(body: string) {
  const text = body.replace(/\s+/g, ' ').trim();
  if (text.length <= DEBATE_EXCERPT_MAX) return text;
  const cut = text.slice(0, DEBATE_EXCERPT_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), DEBATE_EXCERPT_MAX - 40))}…`;
}

/** Nome público de quem escreveu (null: conta eliminada). */
const publicAuthor = (user: DebateRow['author']) =>
  user ? { displayName: user.profile?.displayName ?? null } : null;

function toSummary(row: DebateRow): DebateSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.status === 'visible' ? excerpt(row.body) : '',
    author: publicAuthor(row.author),
    group:
      row.group && row.group.status === 'visible'
        ? { slug: row.group.slug, name: row.group.name }
        : null,
    createdAt: row.createdAt.toISOString(),
    lastActivityAt: row.lastActivityAt.toISOString(),
    commentCount: row._count.comments,
    supportCount: row._count.endorsements,
    isDemo: row.isDemo,
  };
}

/** Contagem por categoria e notas das denúncias abertas (nunca quem denunciou). */
const NOTES_MAX = 5;
function reportSummary(reports: { category: ReportCategory; note: string | null }[]) {
  const categories: Partial<Record<ReportCategory, number>> = {};
  for (const r of reports) categories[r.category] = (categories[r.category] ?? 0) + 1;
  return {
    open: reports.length,
    categories,
    notes: reports
      .map((r) => r.note)
      .filter((n): n is string => Boolean(n))
      .slice(0, NOTES_MAX),
  };
}

const openReports = {
  where: { status: 'open' },
  select: { category: true, note: true },
  orderBy: { createdAt: 'desc' },
} as const;

/**
 * Ágora (entrega 2.8): debates, grupos e seguir. O mais livre e acessível possível
 * (decisão do fundador): qualquer conta abre debates (`debate:create`, até 5 por dia),
 * qualquer membro cria grupos (`group:create`) e qualquer conta entra e sai. Apoiar e
 * seguir são da própria pessoa (só a contagem é pública). Moderação humana a posteriori
 * (`comment:moderate`): ocultar com motivo, restaurar, manter; tudo na auditoria e quem
 * escreveu fica a saber.
 */
export const agoraRoutes: FastifyPluginAsyncZod<{
  db: Database;
  notifier: Notifier;
  isDemo: boolean;
}> = async (app, { db, notifier, isDemo }) => {
  // ───────────────────────── Debates (público) ─────────────────────────

  async function debateMe(row: DebateRow, p: Principal | null): Promise<Debate['me']> {
    if (!p) return null;
    const [endorsed, following] = await Promise.all([
      db.endorsement.count({ where: { userId: p.userId, debateId: row.id } }),
      db.follow.count({ where: { userId: p.userId, debateId: row.id } }),
    ]);
    return { endorsed: endorsed > 0, following: following > 0, mine: row.authorId === p.userId };
  }

  async function toDebate(row: DebateRow, p: Principal | null): Promise<Debate> {
    return {
      ...toSummary(row),
      status: row.status,
      body: row.status === 'visible' ? row.body : null,
      hiddenReason: row.status === 'hidden' ? row.hiddenReason : null,
      followerCount: row._count.follows,
      me: await debateMe(row, p),
    };
  }

  const setCache = (request: FastifyRequest, reply: { header(k: string, v: string): unknown }) => {
    if (request.principal) {
      reply.header('cache-control', 'private, no-store');
    } else {
      reply.header('cache-control', 'public, max-age=15');
      reply.header('vary', 'Authorization');
    }
  };

  app.get(
    '/debates',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['ágora'],
        summary: 'Debates visíveis (com atividade mais recente ou os mais novos); filtro por grupo',
        querystring: debateListQuerySchema,
        response: { 200: debatePageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { sort, group, limit, cursor } = request.query;
      const field = sort === 'active' ? 'lastActivityAt' : 'createdAt';
      const rows = await db.debate.findMany({
        where: {
          AND: [
            { status: 'visible' },
            group ? { group: { slug: group, status: 'visible' } } : {},
            afterCursorBy(field, cursor),
          ],
        },
        select: debateSelect,
        orderBy: [{ [field]: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginateBy(rows, limit, (r) => r[field]);
      setCache(request, reply);
      return { data: page.map(toSummary), nextCursor };
    },
  );

  app.get(
    '/debates/:slug',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['ágora'],
        summary: 'Um debate (ocultado ou apagado: sem texto, com o aviso)',
        params: debateParamsSchema,
        response: { 200: debateSchema, ...errors },
      },
    },
    async (request, reply) => {
      const row = await db.debate.findUnique({
        where: { slug: request.params.slug },
        select: debateSelect,
      });
      if (!row) throw new ApiHttpError('NOT_FOUND');
      setCache(request, reply);
      return toDebate(row, request.principal);
    },
  );

  // ───────────────────────── Debates (da pessoa) ─────────────────────────

  app.post(
    '/me/debates',
    {
      config: {
        access: { permission: 'debate:create' },
        // Contra inundações: até 5 debates por dia (além do limite global).
        rateLimit: { max: 5, timeWindow: '1 day' },
      },
      schema: {
        tags: ['ágora'],
        summary: 'Abrir um debate (num grupo de que faço parte, opcionalmente); passo a segui-lo',
        body: debateCreateSchema,
        response: { 201: debateSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { title, body, groupId } = request.body;
      if (groupId) {
        const member = await db.groupMember.count({
          where: { groupId, userId: p.userId, group: { status: 'visible' } },
        });
        if (member === 0) {
          throw new ApiHttpError('VALIDATION_ERROR', [
            { path: 'body.groupId', issue: 'not_member' },
          ]);
        }
      }
      const slug = await uniqueSlug(
        slugify(title),
        async (s) => (await db.debate.count({ where: { slug: s } })) > 0,
      );
      const row = await db.debate.create({
        data: {
          slug,
          title,
          body,
          authorId: p.userId,
          groupId: groupId ?? null,
          isDemo,
          // Quem abre o debate segue-o (fica a saber dos comentários).
          follows: { create: { userId: p.userId } },
        },
        select: debateSelect,
      });
      return reply.status(201).send(await toDebate(row, p));
    },
  );

  app.delete(
    '/me/debates/:id',
    {
      config: { access: { permission: 'debate:create' } },
      schema: {
        tags: ['ágora'],
        summary: 'Apagar um debate meu (o texto é apagado; os comentários deixam de aparecer)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const updated = await db.debate.updateMany({
        where: { id: request.params.id, authorId: userId, status: { not: 'deleted' } },
        data: { status: 'deleted', body: '', hiddenReason: null },
      });
      if (updated.count === 0) {
        const mine = await db.debate.count({ where: { id: request.params.id, authorId: userId } });
        if (mine === 0) throw new ApiHttpError('NOT_FOUND');
      }
      return reply.status(204).send(null);
    },
  );

  async function visibleDebate(id: string) {
    const debate = await db.debate.findFirst({
      where: { id, status: 'visible' },
      select: { id: true },
    });
    if (!debate) throw new ApiHttpError('NOT_FOUND');
  }

  // Apoiar (nível 1 de voto): como nas propostas, só a contagem é pública.
  async function endorsementState(userId: string, debateId: string) {
    const [mine, supportCount] = await Promise.all([
      db.endorsement.count({ where: { userId, debateId } }),
      db.endorsement.count({ where: { debateId } }),
    ]);
    return { endorsed: mine > 0, supportCount };
  }
  const endorseSchema = (summary: string) => ({
    tags: ['ágora'],
    summary,
    params: idParamsSchema,
    response: { 200: endorsementStateSchema, ...errors },
  });
  app.put(
    '/me/endorsements/debates/:id',
    {
      config: { access: { permission: 'self:update' } },
      schema: endorseSchema('Apoiar um debate (idempotente)'),
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      await visibleDebate(request.params.id);
      await db.endorsement.upsert({
        where: { userId_debateId: { userId, debateId: request.params.id } },
        create: { userId, debateId: request.params.id },
        update: {},
      });
      return endorsementState(userId, request.params.id);
    },
  );
  app.delete(
    '/me/endorsements/debates/:id',
    {
      config: { access: { permission: 'self:update' } },
      schema: endorseSchema('Retirar o apoio a um debate (idempotente)'),
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      await visibleDebate(request.params.id);
      await db.endorsement.deleteMany({ where: { userId, debateId: request.params.id } });
      return endorsementState(userId, request.params.id);
    },
  );

  // Seguir: avisos dos comentários novos (categoria "seguidos").
  async function followState(userId: string, debateId: string) {
    const [mine, followerCount] = await Promise.all([
      db.follow.count({ where: { userId, debateId } }),
      db.follow.count({ where: { debateId } }),
    ]);
    return { following: mine > 0, followerCount };
  }
  const followSchema = (summary: string) => ({
    tags: ['ágora'],
    summary,
    params: idParamsSchema,
    response: { 200: followStateSchema, ...errors },
  });
  app.put(
    '/me/follows/debates/:id',
    {
      config: { access: { permission: 'self:update' } },
      schema: followSchema('Seguir um debate (idempotente)'),
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      await visibleDebate(request.params.id);
      await db.follow.upsert({
        where: { userId_debateId: { userId, debateId: request.params.id } },
        create: { userId, debateId: request.params.id },
        update: {},
      });
      return followState(userId, request.params.id);
    },
  );
  app.delete(
    '/me/follows/debates/:id',
    {
      config: { access: { permission: 'self:update' } },
      schema: followSchema('Deixar de seguir um debate (idempotente)'),
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      // Deixar de seguir funciona mesmo num debate já ocultado ou apagado.
      await db.follow.deleteMany({ where: { userId, debateId: request.params.id } });
      return followState(userId, request.params.id);
    },
  );

  // ───────────────────────── Grupos ─────────────────────────

  async function toGroup(row: GroupRow, p: Principal | null): Promise<Group> {
    const member = p
      ? await db.groupMember.findUnique({
          where: { groupId_userId: { groupId: row.id, userId: p.userId } },
          select: { role: true },
        })
      : null;
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      creator: publicAuthor(row.creator),
      memberCount: row._count.members,
      debateCount: row._count.debates,
      createdAt: row.createdAt.toISOString(),
      isDemo: row.isDemo,
      me: p ? { member: member !== null, role: member?.role ?? null } : null,
    };
  }

  app.get(
    '/groups',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['ágora'],
        summary: 'Grupos visíveis (mais novos primeiro)',
        querystring: groupListQuerySchema,
        response: { 200: groupPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { limit, cursor } = request.query;
      const rows = await db.group.findMany({
        where: { AND: [{ status: 'visible' }, afterCursorBy('createdAt', cursor)] },
        select: groupSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginateBy(rows, limit, (r) => r.createdAt);
      setCache(request, reply);
      return {
        data: await Promise.all(page.map((r) => toGroup(r, request.principal))),
        nextCursor,
      };
    },
  );

  app.get(
    '/groups/:slug',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['ágora'],
        summary: 'Um grupo visível',
        params: groupParamsSchema,
        response: { 200: groupSchema, ...errors },
      },
    },
    async (request, reply) => {
      const row = await db.group.findFirst({
        where: { slug: request.params.slug, status: 'visible' },
        select: groupSelect,
      });
      if (!row) throw new ApiHttpError('NOT_FOUND');
      setCache(request, reply);
      return toGroup(row, request.principal);
    },
  );

  app.post(
    '/me/groups',
    {
      config: {
        access: { permission: 'group:create' },
        rateLimit: { max: 5, timeWindow: '1 day' },
      },
      schema: {
        tags: ['ágora'],
        summary: 'Criar um grupo (qualquer membro; quem cria fica como dono)',
        body: groupCreateSchema,
        response: { 201: groupSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { name, description } = request.body;
      const slug = await uniqueSlug(
        slugify(name).slice(0, 70),
        async (s) => (await db.group.count({ where: { slug: s } })) > 0,
      );
      const row = await db.group.create({
        data: {
          slug,
          name,
          description,
          creatorId: p.userId,
          isDemo,
          members: { create: { userId: p.userId, role: 'owner' } },
        },
        select: groupSelect,
      });
      return reply.status(201).send(await toGroup(row, p));
    },
  );

  const membershipSchema = (summary: string) => ({
    tags: ['ágora'],
    summary,
    params: idParamsSchema,
    response: { 200: groupSchema, ...errors },
  });
  async function visibleGroup(id: string) {
    const row = await db.group.findFirst({ where: { id, status: 'visible' }, select: groupSelect });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }
  app.put(
    '/me/groups/:id/membership',
    {
      config: { access: { permission: 'self:update' } },
      schema: membershipSchema('Entrar num grupo (idempotente)'),
    },
    async (request) => {
      const p = requirePrincipal(request);
      await visibleGroup(request.params.id);
      await db.groupMember.upsert({
        where: { groupId_userId: { groupId: request.params.id, userId: p.userId } },
        create: { groupId: request.params.id, userId: p.userId },
        update: {},
      });
      return toGroup(await visibleGroup(request.params.id), p);
    },
  );
  app.delete(
    '/me/groups/:id/membership',
    {
      config: { access: { permission: 'self:update' } },
      schema: membershipSchema('Sair de um grupo (idempotente; os debates que abri ficam)'),
    },
    async (request) => {
      const p = requirePrincipal(request);
      await visibleGroup(request.params.id);
      await db.groupMember.deleteMany({ where: { groupId: request.params.id, userId: p.userId } });
      return toGroup(await visibleGroup(request.params.id), p);
    },
  );

  // ───────────────────────── Moderação (comment:moderate) ─────────────────────────

  const moderatedAuthor = (user: DebateRow['author']) =>
    user
      ? { id: user.id, displayName: user.profile?.displayName ?? null, status: user.status }
      : null;

  const debateModerationSelect = { ...debateSelect, reports: openReports } as const;
  type DebateModerationRow = Prisma.DebateGetPayload<{ select: typeof debateModerationSelect }>;
  const toDebateItem = (row: DebateModerationRow): DebateModerationItem => ({
    debate: {
      id: row.id,
      slug: row.slug,
      title: row.title,
      body: row.body,
      status: row.status,
      hiddenReason: row.hiddenReason,
      createdAt: row.createdAt.toISOString(),
      isDemo: row.isDemo,
      author: moderatedAuthor(row.author),
    },
    reports: reportSummary(row.reports),
  });

  const groupModerationSelect = { ...groupSelect, reports: openReports } as const;
  type GroupModerationRow = Prisma.GroupGetPayload<{ select: typeof groupModerationSelect }>;
  const toGroupItem = (row: GroupModerationRow): GroupModerationItem => ({
    group: {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      status: row.status,
      hiddenReason: row.hiddenReason,
      createdAt: row.createdAt.toISOString(),
      isDemo: row.isDemo,
      creator: moderatedAuthor(row.creator),
    },
    reports: reportSummary(row.reports),
  });

  app.get(
    '/admin/moderation/debates',
    {
      config: { access: { permission: 'comment:moderate' } },
      schema: {
        tags: ['moderação'],
        summary: 'Debates com denúncias abertas, ou ocultados (para restaurar)',
        querystring: moderationQuerySchema,
        response: { 200: debateModerationPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { view, limit, cursor } = request.query;
      const rows = await db.debate.findMany({
        where: {
          AND: [
            view === 'hidden'
              ? { status: 'hidden' }
              : { status: 'visible', reports: { some: { status: 'open' } } },
            afterCursorBy('createdAt', cursor),
          ],
        },
        select: debateModerationSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginateBy(rows, limit, (r) => r.createdAt);
      reply.header('cache-control', 'private, no-store');
      return { data: page.map(toDebateItem), nextCursor };
    },
  );

  app.get(
    '/admin/moderation/groups',
    {
      config: { access: { permission: 'comment:moderate' } },
      schema: {
        tags: ['moderação'],
        summary: 'Grupos com denúncias abertas, ou ocultados (para restaurar)',
        querystring: moderationQuerySchema,
        response: { 200: groupModerationPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { view, limit, cursor } = request.query;
      const rows = await db.group.findMany({
        where: {
          AND: [
            view === 'hidden'
              ? { status: 'hidden' }
              : { status: 'visible', reports: { some: { status: 'open' } } },
            afterCursorBy('createdAt', cursor),
          ],
        },
        select: groupModerationSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginateBy(rows, limit, (r) => r.createdAt);
      reply.header('cache-control', 'private, no-store');
      return { data: page.map(toGroupItem), nextCursor };
    },
  );

  type Action = 'hide' | 'restore' | 'dismiss';
  const after = (action: Action) => (action === 'hide' ? 'hidden' : 'visible');

  /** Fecha as denúncias abertas (ocultar → resolvidas; manter → arquivadas). */
  const closeReports = (
    tx: Prisma.TransactionClient,
    where: Prisma.ReportWhereInput,
    action: Action,
    userId: string,
  ) =>
    action === 'restore'
      ? Promise.resolve()
      : tx.report.updateMany({
          where: { ...where, status: 'open' },
          data: {
            status: action === 'hide' ? 'resolved' : 'dismissed',
            resolvedById: userId,
            resolvedAt: new Date(),
          },
        });

  async function decideDebate(
    request: FastifyRequest,
    id: string,
    action: Action,
    category?: ReportCategory,
  ) {
    const p = requirePrincipal(request);
    const item = await db.$transaction(async (tx) => {
      const current = await tx.debate.findUnique({ where: { id }, select: debateModerationSelect });
      if (!current) throw new ApiHttpError('NOT_FOUND');
      const allowed =
        action === 'restore' ? current.status === 'hidden' : current.status === 'visible';
      if (!allowed) throw new ApiHttpError('CONFLICT');
      await closeReports(tx, { debateId: id }, action, p.userId);
      if (action !== 'dismiss') {
        await tx.debate.update({
          where: { id },
          data:
            action === 'hide'
              ? { status: 'hidden', hiddenReason: category ?? null }
              : { status: 'visible', hiddenReason: null },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: p.userId,
          action: `debate.${action}`,
          entityType: 'debate',
          entityId: id,
          before: { status: current.status, openReports: current.reports.length },
          after: { status: after(action), ...(category && { reason: category }) },
          requestId: request.id,
        },
      });
      return toDebateItem(
        await tx.debate.findUniqueOrThrow({ where: { id }, select: debateModerationSelect }),
      );
    });
    const author = item.debate.author;
    if (author && action !== 'dismiss') {
      await notifier.notify([
        {
          userId: author.id,
          type: action === 'hide' ? 'debate.hidden' : 'debate.restored',
          data: {
            debateSlug: item.debate.slug,
            debateTitle: item.debate.title,
            ...(category && { reason: category }),
          },
        },
      ]);
    }
    return item;
  }

  async function decideGroup(
    request: FastifyRequest,
    id: string,
    action: Action,
    category?: ReportCategory,
  ) {
    const p = requirePrincipal(request);
    const item = await db.$transaction(async (tx) => {
      const current = await tx.group.findUnique({ where: { id }, select: groupModerationSelect });
      if (!current) throw new ApiHttpError('NOT_FOUND');
      const allowed =
        action === 'restore' ? current.status === 'hidden' : current.status === 'visible';
      if (!allowed) throw new ApiHttpError('CONFLICT');
      await closeReports(tx, { groupId: id }, action, p.userId);
      if (action !== 'dismiss') {
        await tx.group.update({
          where: { id },
          data:
            action === 'hide'
              ? { status: 'hidden', hiddenReason: category ?? null }
              : { status: 'visible', hiddenReason: null },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: p.userId,
          action: `group.${action}`,
          entityType: 'group',
          entityId: id,
          before: { status: current.status, openReports: current.reports.length },
          after: { status: after(action), ...(category && { reason: category }) },
          requestId: request.id,
        },
      });
      return toGroupItem(
        await tx.group.findUniqueOrThrow({ where: { id }, select: groupModerationSelect }),
      );
    });
    const creator = item.group.creator;
    if (creator && action !== 'dismiss') {
      await notifier.notify([
        {
          userId: creator.id,
          type: action === 'hide' ? 'group.hidden' : 'group.restored',
          data: {
            groupSlug: item.group.slug,
            groupName: item.group.name,
            ...(category && { reason: category }),
          },
        },
      ]);
    }
    return item;
  }

  const moderate = { access: { permission: 'comment:moderate' as const } };
  const debateAction = (summary: string) => ({
    config: moderate,
    schema: {
      tags: ['moderação'],
      summary,
      params: idParamsSchema,
      response: { 200: debateModerationItemSchema, ...errors },
    },
  });
  const groupAction = (summary: string) => ({
    config: moderate,
    schema: {
      tags: ['moderação'],
      summary,
      params: idParamsSchema,
      response: { 200: groupModerationItemSchema, ...errors },
    },
  });

  app.post(
    '/admin/moderation/debates/:id/hide',
    {
      config: moderate,
      schema: {
        ...debateAction('Ocultar um debate com motivo (resolve as denúncias)').schema,
        body: hideCommentSchema,
      },
    },
    async (request) => decideDebate(request, request.params.id, 'hide', request.body.category),
  );
  app.post(
    '/admin/moderation/debates/:id/restore',
    debateAction('Restaurar um debate ocultado'),
    async (request) => decideDebate(request, request.params.id, 'restore'),
  );
  app.post(
    '/admin/moderation/debates/:id/dismiss',
    debateAction('Manter o debate e arquivar as denúncias'),
    async (request) => decideDebate(request, request.params.id, 'dismiss'),
  );
  app.post(
    '/admin/moderation/groups/:id/hide',
    {
      config: moderate,
      schema: {
        ...groupAction('Ocultar um grupo com motivo (resolve as denúncias)').schema,
        body: hideCommentSchema,
      },
    },
    async (request) => decideGroup(request, request.params.id, 'hide', request.body.category),
  );
  app.post(
    '/admin/moderation/groups/:id/restore',
    groupAction('Restaurar um grupo ocultado'),
    async (request) => decideGroup(request, request.params.id, 'restore'),
  );
  app.post(
    '/admin/moderation/groups/:id/dismiss',
    groupAction('Manter o grupo e arquivar as denúncias'),
    async (request) => decideGroup(request, request.params.id, 'dismiss'),
  );
};
