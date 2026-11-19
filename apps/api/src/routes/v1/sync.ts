import type { Database } from '@republica/database';
import {
  apiErrorSchema,
  PUBLIC_PROPOSAL_STATUSES,
  preferencesSchema,
  savedItemParamsSchema,
  savedItemSchema,
  syncChangesQuerySchema,
  syncChangesSchema,
  updatePreferencesSchema,
  type Locale,
  type Preferences,
  type SavedItem,
  type SavedItemRef,
  type SavedTargetType,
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
  429: apiErrorSchema,
};

/** Máximo devolvido de uma vez (os clientes guardam poucas centenas de itens). */
const SAVED_LIMIT = 500;

const DEFAULT_PREFERENCES: Preferences = {
  locale: 'pt-PT',
  theme: 'system',
  reducedMotion: false,
  fontScale: 1,
};

type PreferencesRow = {
  locale: string;
  theme: Preferences['theme'];
  reducedMotion: boolean;
  fontScale: { toString(): string };
};
const toPreferences = (row: PreferencesRow | null): Preferences =>
  row
    ? {
        locale: row.locale as Locale,
        theme: row.theme,
        reducedMotion: row.reducedMotion,
        fontScale: Number(row.fontScale.toString()),
      }
    : DEFAULT_PREFERENCES;

const preferencesSelect = {
  locale: true,
  theme: true,
  reducedMotion: true,
  fontScale: true,
  updatedAt: true,
} as const;

/**
 * Sincronização entre dispositivos (ADR-007, docs/synchronization.md): preferências por
 * campo (vence a alteração mais recente, hora do servidor) e itens guardados (conjunto:
 * guardar e retirar são idempotentes). Só o próprio utilizador vê e altera os seus dados.
 */
export const syncRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  /** Título e slug dos alvos ainda públicos (o resto não se mostra nem se deixa guardar). */
  async function visibleTargets(type: SavedTargetType, ids: string[]) {
    if (ids.length === 0) return new Map<string, { title: string; slug: string }>();
    const where = {
      id: { in: ids },
      visibility: 'public' as const,
      deletedAt: null,
      publishedAt: { not: null },
    };
    const select = { id: true, title: true, slug: true } as const;
    const rows =
      type === 'proposal'
        ? await db.proposal.findMany({
            where: { ...where, status: { in: [...PUBLIC_PROPOSAL_STATUSES] } },
            select,
          })
        : type === 'post'
          ? await db.post.findMany({ where: { ...where, status: 'published' }, select })
          : await db.document.findMany({ where: { ...where, status: 'published' }, select });
    return new Map(rows.map((r) => [r.id, { title: r.title, slug: r.slug }]));
  }

  /** Separa os guardados com alvo público (mostrar) dos que deixaram de o ser. */
  async function describe(
    rows: { targetType: SavedTargetType; targetId: string; updatedAt: Date }[],
  ): Promise<{ visible: SavedItem[]; hidden: SavedItemRef[] }> {
    const visible: SavedItem[] = [];
    const hidden: SavedItemRef[] = [];
    for (const type of ['proposal', 'post', 'document'] as const) {
      const ofType = rows.filter((r) => r.targetType === type);
      const targets = await visibleTargets(
        type,
        ofType.map((r) => r.targetId),
      );
      for (const r of ofType) {
        const target = targets.get(r.targetId);
        if (target) {
          visible.push({
            targetType: type,
            targetId: r.targetId,
            ...target,
            savedAt: r.updatedAt.toISOString(),
          });
        } else {
          hidden.push({ targetType: type, targetId: r.targetId });
        }
      }
    }
    visible.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    return { visible, hidden };
  }

  app.patch(
    '/me/preferences',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['sincronização'],
        summary: 'Alterar as minhas preferências (só os campos enviados)',
        body: updatePreferencesSchema,
        response: { 200: preferencesSchema, ...errors },
      },
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      const { locale, theme, reducedMotion, fontScale } = request.body;
      // Só os campos enviados (sem chaves a undefined).
      const changes = {
        ...(locale !== undefined && { locale }),
        ...(theme !== undefined && { theme }),
        ...(reducedMotion !== undefined && { reducedMotion }),
        ...(fontScale !== undefined && { fontScale }),
      };
      const stamp = new Date().toISOString();
      const current = await db.userPreferences.findUnique({
        where: { userId },
        select: { fieldUpdatedAt: true },
      });
      // Hora do servidor por campo: em conflito, vence a alteração mais recente.
      const fieldUpdatedAt = {
        ...((current?.fieldUpdatedAt as Record<string, string> | null) ?? {}),
        ...Object.fromEntries(Object.keys(changes).map((field) => [field, stamp])),
      };
      const row = await db.userPreferences.upsert({
        where: { userId },
        create: { userId, ...changes, fieldUpdatedAt },
        update: { ...changes, fieldUpdatedAt },
        select: preferencesSelect,
      });
      return toPreferences(row);
    },
  );

  app.get(
    '/me/saved',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['sincronização'],
        summary: 'Os meus itens guardados (só os que continuam públicos)',
        response: { 200: z.object({ data: z.array(savedItemSchema) }), ...errors },
      },
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      const rows = await db.savedItem.findMany({
        where: { userId, deletedAt: null },
        select: { targetType: true, targetId: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: SAVED_LIMIT,
      });
      return { data: (await describe(rows)).visible };
    },
  );

  app.put(
    '/me/saved/:targetType/:targetId',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['sincronização'],
        summary: 'Guardar um conteúdo público (idempotente)',
        params: savedItemParamsSchema,
        response: { 200: savedItemSchema, ...errors },
      },
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      const { targetType, targetId } = request.params;
      const target = (await visibleTargets(targetType, [targetId])).get(targetId);
      // Rascunhos e conteúdos privados não se guardam (nem se revela que existem).
      if (!target) throw new ApiHttpError('NOT_FOUND');
      const row = await db.savedItem.upsert({
        where: { userId_targetType_targetId: { userId, targetType, targetId } },
        create: { userId, targetType, targetId },
        update: { deletedAt: null },
        select: { updatedAt: true },
      });
      return { targetType, targetId, ...target, savedAt: row.updatedAt.toISOString() };
    },
  );

  app.delete(
    '/me/saved/:targetType/:targetId',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['sincronização'],
        summary: 'Retirar dos guardados (idempotente)',
        params: savedItemParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const { targetType, targetId } = request.params;
      // Fica a marca (deletedAt) para os outros dispositivos o retirarem também.
      await db.savedItem.updateMany({
        where: { userId, targetType, targetId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/sync/changes',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['sincronização'],
        summary: 'Alterações desde o cursor: preferências e itens guardados',
        querystring: syncChangesQuerySchema,
        response: { 200: syncChangesSchema, ...errors },
      },
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      // O cursor é tirado antes das leituras: o que mudar durante o pedido vem no seguinte.
      const cursor = new Date();
      const since = request.query.since ? new Date(request.query.since) : null;

      const prefs = await db.userPreferences.findUnique({
        where: { userId },
        select: preferencesSelect,
      });
      const preferences =
        !since || (prefs && prefs.updatedAt > since && prefs.updatedAt <= cursor)
          ? toPreferences(prefs)
          : null;

      const rows = await db.savedItem.findMany({
        where: since
          ? { userId, updatedAt: { gt: since, lte: cursor } }
          : { userId, deletedAt: null },
        select: { targetType: true, targetId: true, updatedAt: true, deletedAt: true },
        orderBy: { updatedAt: 'asc' },
        take: SAVED_LIMIT,
      });
      const removed = rows
        .filter((r) => r.deletedAt)
        .map((r) => ({ targetType: r.targetType, targetId: r.targetId }));
      const { visible, hidden } = await describe(rows.filter((r) => !r.deletedAt));
      return {
        cursor: cursor.toISOString(),
        preferences,
        // Sem cursor (estado completo) não há nada a retirar no cliente.
        saved: { upserts: visible, deletes: since ? [...removed, ...hidden] : [] },
      };
    },
  );
};
