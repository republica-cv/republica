import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ApiHttpError } from '../lib/errors.ts';

const healthSchema = z.object({ status: z.literal('ok'), uptimeSeconds: z.number() });
const readySchema = z.object({ status: z.literal('ready') });

/**
 * /health — o processo está vivo (não toca na BD; usado pelo orquestrador para reiniciar).
 * /ready  — dependências acessíveis (BD); usado para receber tráfego (especificação §58).
 */
export const healthRoutes: FastifyPluginAsyncZod<{ checkDatabase: () => Promise<void> }> = async (
  app,
  { checkDatabase },
) => {
  app.get(
    '/health',
    {
      config: { access: 'public', rateLimit: false },
      schema: { tags: ['sistema'], response: { 200: healthSchema } },
    },
    async () => ({ status: 'ok' as const, uptimeSeconds: Math.round(process.uptime()) }),
  );

  app.get(
    '/ready',
    {
      config: { access: 'public', rateLimit: false },
      schema: { tags: ['sistema'], response: { 200: readySchema } },
    },
    async (request) => {
      try {
        await checkDatabase();
      } catch (err) {
        request.log.error({ err }, 'base de dados indisponível');
        throw new ApiHttpError('SERVICE_UNAVAILABLE');
      }
      return { status: 'ready' as const };
    },
  );
};
