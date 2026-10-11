import type { FastifyInstance } from 'fastify';
import { ApiHttpError } from '../lib/errors.ts';

/**
 * Política de acesso obrigatória: TODAS as rotas declaram `config.access`.
 * Uma rota sem política impede o arranque da API (regra: nunca criar endpoints sem autorização).
 *
 * - `'public'`: leitura pública, sem sessão.
 * - `{ permission }`: exige sessão e permissão RBAC. Até à entrega 1.5 (autenticação),
 *   é sempre recusado com 401 — negar por defeito.
 */
export type AccessPolicy = 'public' | { permission: string };

declare module 'fastify' {
  interface FastifyContextConfig {
    access?: AccessPolicy;
  }
}

/** Rotas internas de plugins que não passam por esta política. */
const EXEMPT_PREFIXES = ['/api/v1/docs']; // documentação OpenAPI (só fora de produção)
const isCorsPreflight = (method: string | string[], url: string) =>
  url === '*' && (method === 'OPTIONS' || (Array.isArray(method) && method.includes('OPTIONS')));

export function registerAccessPolicy(app: FastifyInstance) {
  app.addHook('onRoute', (route) => {
    if (isCorsPreflight(route.method, route.url)) return;
    if (EXEMPT_PREFIXES.some((prefix) => route.url.startsWith(prefix))) return;
    if (!route.config?.access) {
      throw new Error(
        `Rota sem política de acesso: ${String(route.method)} ${route.url}. Declare config.access.`,
      );
    }
  });

  app.addHook('preHandler', async (request) => {
    const access = request.routeOptions.config.access;
    if (access === undefined || access === 'public') return;
    // Autenticação e RBAC chegam na entrega 1.5. Até lá, rotas protegidas são recusadas.
    throw new ApiHttpError('UNAUTHORIZED');
  });
}
