import { activeRoles } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import { evaluateFlags } from '@republica/feature-flags';
import {
  adminFlagSchema,
  apiErrorSchema,
  flagParamsSchema,
  flagRulesSchema,
  flagsQuerySchema,
  flagsResponseSchema,
  updateFlagSchema,
  type AdminFlag,
  type AppEnvironment,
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

type FlagRow = {
  key: string;
  description: string;
  enabled: boolean;
  rules: Prisma.JsonValue;
  updatedAt: Date;
};

/** Para o painel: regras inválidas na BD aparecem vazias (e a flag fica desligada). */
const toAdminFlag = (row: FlagRow): AdminFlag => {
  const rules = flagRulesSchema.safeParse(row.rules);
  return {
    key: row.key,
    description: row.description,
    enabled: row.enabled,
    rules: rules.success ? rules.data : {},
    updatedAt: row.updatedAt.toISOString(),
  };
};

const select = {
  key: true,
  description: true,
  enabled: true,
  rules: true,
  updatedAt: true,
} as const;

/**
 * Feature flags (docs/feature-flags.md). As regras ficam no servidor: cada cliente recebe
 * só chave → ligada para o seu contexto (plataforma, papéis desta sessão, ambiente).
 * As flags controlam o que a interface mostra; a autorização continua nas rotas.
 */
export const flagRoutes: FastifyPluginAsyncZod<{
  db: Database;
  environment: AppEnvironment;
}> = async (app, { db, environment }) => {
  app.get(
    '/flags',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['flags'],
        summary: 'Flags ativas para quem pede (com ou sem sessão)',
        querystring: flagsQuerySchema,
        response: { 200: flagsResponseSchema, ...errors },
      },
    },
    async (request, reply) => {
      const rows = await db.featureFlag.findMany({
        select: { key: true, enabled: true, rules: true },
        orderBy: { key: 'asc' },
      });
      const principal = request.principal;
      const flags = evaluateFlags(rows, {
        environment,
        platform: request.query.platform,
        roles: principal ? activeRoles(principal) : [],
        userId: principal?.userId ?? null,
      });
      // Com sessão o resultado é pessoal: nunca em caches partilhadas.
      reply.header(
        'cache-control',
        principal ? 'private, no-store' : 'public, max-age=60, stale-while-revalidate=300',
      );
      if (!principal) reply.header('vary', 'Authorization');
      return { flags };
    },
  );

  app.get(
    '/admin/flags',
    {
      config: { access: { permission: 'feature_flag:manage' } },
      schema: {
        tags: ['flags'],
        summary: 'Todas as flags com as regras (gestão)',
        response: { 200: z.object({ data: z.array(adminFlagSchema) }), ...errors },
      },
    },
    async (_request, reply) => {
      const rows = await db.featureFlag.findMany({ select, orderBy: { key: 'asc' } });
      reply.header('cache-control', 'private, no-store');
      return { data: rows.map(toAdminFlag) };
    },
  );

  app.patch(
    '/admin/flags/:key',
    {
      config: { access: { permission: 'feature_flag:manage' } },
      schema: {
        tags: ['flags'],
        summary: 'Ligar, desligar ou mudar as regras de uma flag (com auditoria)',
        params: flagParamsSchema,
        body: updateFlagSchema,
        response: { 200: adminFlagSchema, ...errors },
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const { key } = request.params;
      const { enabled, rules } = request.body;
      // As flags nascem por migração/seed (com descrição); aqui só se alteram.
      const updated = await db.$transaction(async (tx) => {
        const before = await tx.featureFlag.findUnique({ where: { key }, select });
        if (!before) throw new ApiHttpError('NOT_FOUND');
        const row = await tx.featureFlag.update({
          where: { key },
          data: {
            ...(enabled !== undefined && { enabled }),
            ...(rules !== undefined && { rules: rules as Prisma.InputJsonValue }),
          },
          select,
        });
        await tx.auditLog.create({
          data: {
            actorId: p.userId,
            action: 'feature_flag.update',
            entityType: 'feature_flag',
            entityId: key,
            before: { enabled: before.enabled, rules: before.rules ?? {} } as Prisma.InputJsonValue,
            after: { enabled: row.enabled, rules: row.rules ?? {} } as Prisma.InputJsonValue,
            requestId: request.id,
          },
        });
        return row;
      });
      return toAdminFlag(updated);
    },
  );
};
