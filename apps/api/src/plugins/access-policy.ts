import { authorize, type Permission, type Principal } from '@republica/auth';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AuthService } from '../auth/service.ts';
import { ApiHttpError } from '../lib/errors.ts';

/**
 * Política de acesso obrigatória: TODAS as rotas declaram `config.access`.
 * Uma rota sem política impede o arranque da API (regra: nunca criar endpoints sem autorização).
 *
 * - `'public'`: leitura pública, sem sessão.
 * - `'optional'`: pública, mas identifica quem pede se houver um token válido (ex.: flags
 *   com regras por papel). Um token inválido conta como anónimo, nunca dá erro.
 * - `'authenticated'`: qualquer sessão válida.
 * - `{ permission }`: sessão válida + permissão RBAC (com MFA para papéis administrativos).
 *   Verificações por recurso (ex.: âmbito territorial) fazem-se na rota com `authorize()`.
 */
export type AccessPolicy = 'public' | 'optional' | 'authenticated' | { permission: Permission };

declare module 'fastify' {
  interface FastifyContextConfig {
    access?: AccessPolicy;
  }
  interface FastifyRequest {
    /** Preenchido em rotas não públicas, depois da autenticação. */
    principal: Principal | null;
  }
}

/** O principal de uma rota não pública (sempre definido depois do preValidation). */
export function requirePrincipal(request: FastifyRequest): Principal {
  if (!request.principal) throw new ApiHttpError('UNAUTHORIZED');
  return request.principal;
}

/** Rotas internas de plugins que não passam por esta política. */
const EXEMPT_PREFIXES = ['/api/v1/docs']; // documentação OpenAPI (só fora de produção)
const isCorsPreflight = (method: string | string[], url: string) =>
  url === '*' && (method === 'OPTIONS' || (Array.isArray(method) && method.includes('OPTIONS')));

export function registerAccessPolicy(app: FastifyInstance, auth: AuthService) {
  app.decorateRequest('principal', null);

  app.addHook('onRoute', (route) => {
    if (isCorsPreflight(route.method, route.url)) return;
    if (EXEMPT_PREFIXES.some((prefix) => route.url.startsWith(prefix))) return;
    if (!route.config?.access) {
      throw new Error(
        `Rota sem política de acesso: ${String(route.method)} ${route.url}. Declare config.access.`,
      );
    }
  });

  // Antes da validação: sem sessão ou permissão, a resposta é 401/403, nunca um 400
  // que revele o formato esperado do pedido.
  app.addHook('preValidation', async (request) => {
    const access = request.routeOptions.config.access;
    if (access === undefined || access === 'public') return;

    const deviceHeader = request.headers['x-device-id'];
    const authenticate = () =>
      auth.authenticate(request.headers.authorization, {
        userAgent: request.headers['user-agent'],
        deviceId: typeof deviceHeader === 'string' ? deviceHeader : undefined,
      });

    if (access === 'optional') {
      if (!request.headers.authorization) return;
      request.principal = await authenticate().catch(() => null);
      return;
    }

    const principal = await authenticate();
    request.principal = principal;

    if (access === 'authenticated') return;
    const result = authorize(principal, access.permission);
    if (!result.allowed) throw new ApiHttpError(result.reason);
  });
}
