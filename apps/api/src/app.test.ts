import type { Principal } from '@republica/auth';
import { apiErrorSchema } from '@republica/validation';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import type { AuthService } from './auth/service.ts';
import { loadConfig } from './config/env.ts';
import { afterCursor, decodeCursor, encodeCursor, paginate } from './lib/cursor.ts';
import { ApiHttpError } from './lib/errors.ts';
import { registerAccessPolicy } from './plugins/access-policy.ts';
import { registerErrorHandling } from './plugins/error-handler.ts';
import { buildTestApp, testConfig } from './test-helpers.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('configuração', () => {
  it('falha no arranque com mensagem clara se faltar DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it('rejeita URLs que não sejam Postgres', () => {
    expect(() => loadConfig({ DATABASE_URL: 'https://exemplo.cv' })).toThrow(/DATABASE_URL/);
  });

  it('separa as origens CORS', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgresql://u:p@h:5432/d',
      SUPABASE_URL: 'https://x.supabase.co',
      CORS_ORIGINS: 'https://republica.cv, https://admin.republica.cv',
    });
    expect(config.corsOrigins).toEqual(['https://republica.cv', 'https://admin.republica.cv']);
  });
});

describe('saúde', () => {
  it('/health responde sem tocar na BD', async () => {
    const app = await buildTestApp({
      checkDatabase: async () => {
        throw new Error('não devia ser chamado');
      },
    });
    const res = await app.inject('/health');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
  });

  it('/ready devolve 200 quando a BD responde', async () => {
    const app = await buildTestApp();
    const res = await app.inject('/ready');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ready' });
  });

  it('/ready devolve 503 no formato de erro quando a BD falha', async () => {
    const app = await buildTestApp({
      checkDatabase: async () => {
        throw new Error('ligação recusada');
      },
    });
    const res = await app.inject('/ready');
    expect(res.statusCode).toBe(503);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('SERVICE_UNAVAILABLE');
    expect(res.body).not.toContain('ligação recusada');
  });
});

describe('formato de erro', () => {
  it('404 para rotas inexistentes, com requestId igual ao cabeçalho', async () => {
    const app = await buildTestApp();
    const res = await app.inject('/api/v1/nao-existe');
    expect(res.statusCode).toBe(404);
    const { error } = apiErrorSchema.parse(res.json());
    expect(error.code).toBe('NOT_FOUND');
    expect(error.requestId).toMatch(UUID);
    expect(res.headers['x-request-id']).toBe(error.requestId);
  });

  it('não aceita ids de pedido vindos do cliente', async () => {
    const app = await buildTestApp();
    const res = await app.inject({
      url: '/health',
      headers: { 'x-request-id': 'injetado\nfalso' },
    });
    expect(res.headers['x-request-id']).toMatch(UUID);
  });

  it('validação: 400 com o caminho do campo inválido', async () => {
    const app = await buildTestApp();
    const res = await app.inject('/api/v1/proposals?limit=0&status=draft');
    expect(res.statusCode).toBe(400);
    const { error } = apiErrorSchema.parse(res.json());
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details.map((d) => d.path)).toEqual(
      expect.arrayContaining(['querystring.limit', 'querystring.status']),
    );
  });

  it('não permite pedir rascunhos pela API pública (status=draft é inválido)', async () => {
    const app = await buildTestApp();
    const res = await app.inject('/api/v1/proposals?status=in_review');
    expect(res.statusCode).toBe(400);
  });

  it('cursor adulterado: 400 BAD_REQUEST', async () => {
    const app = await buildTestApp();
    const res = await app.inject('/api/v1/proposals?cursor=nao-e-um-cursor');
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatchObject({ code: 'BAD_REQUEST', details: [{ path: 'cursor' }] });
  });

  it('mensagem no idioma pedido (en) e pt-PT por defeito', async () => {
    const app = await buildTestApp();
    const en = await app.inject({ url: '/x', headers: { 'accept-language': 'en-GB,en;q=0.9' } });
    const pt = await app.inject('/x');
    expect(en.json().error.message).toBe('Resource not found.');
    expect(pt.json().error.message).toBe('Recurso não encontrado.');
  });

  it('erros inesperados devolvem 500 sem detalhes internos', async () => {
    const app = Fastify({ logger: false });
    registerErrorHandling(app);
    app.get('/rebenta', async () => {
      throw new Error('SELECT * FROM segredo');
    });
    const res = await app.inject('/rebenta');
    expect(res.statusCode).toBe(500);
    expect(res.json().error.code).toBe('INTERNAL_ERROR');
    expect(res.body).not.toContain('segredo');
  });
});

describe('política de acesso', () => {
  /** Autenticação falsa: o token é a chave de um principal pré-definido. */
  const PRINCIPALS: Record<string, Principal> = {
    user: { userId: 'u-user', sessionId: 's1', aal: 'aal1', roles: [{ role: 'USER' }] },
    editor: {
      userId: 'u-editor',
      sessionId: 's2',
      aal: 'aal1',
      roles: [{ role: 'EDITOR' }, { role: 'USER' }],
    },
    'editor-mfa': {
      userId: 'u-editor',
      sessionId: 's3',
      aal: 'aal2',
      roles: [{ role: 'EDITOR' }, { role: 'USER' }],
    },
  };
  let authCalls = 0;
  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      authCalls++;
      const principal = PRINCIPALS[authorization?.replace('Bearer ', '') ?? ''];
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function policyApp() {
    const app = Fastify({ logger: false });
    registerErrorHandling(app);
    registerAccessPolicy(app, fakeAuth);
    app.get('/publica', { config: { access: 'public' } }, async () => 'ok');
    app.get(
      '/opcional',
      { config: { access: 'optional' } },
      async (req) => req.principal?.userId ?? 'anonimo',
    );
    app.get(
      '/sessao',
      { config: { access: 'authenticated' } },
      async (req) => req.principal?.userId,
    );
    app.get(
      '/publicar',
      { config: { access: { permission: 'proposal:publish' } } },
      async () => 'publicado',
    );
    return app;
  }
  const as = (token: string) => ({ authorization: `Bearer ${token}` });

  it('impede o arranque se uma rota não declarar config.access', () => {
    const app = Fastify({ logger: false });
    registerAccessPolicy(app, fakeAuth);
    expect(() => app.get('/sem-politica', async () => 'x')).toThrow(/sem política de acesso/);
  });

  it('rotas públicas não tentam autenticar', async () => {
    const app = await policyApp();
    authCalls = 0;
    const res = await app.inject({ url: '/publica', headers: as('token-invalido') });
    expect(res.statusCode).toBe(200);
    expect(authCalls).toBe(0);
  });

  it('"optional": identifica com token válido; sem token ou inválido é anónimo', async () => {
    const app = await policyApp();
    authCalls = 0;
    expect((await app.inject('/opcional')).body).toBe('anonimo');
    expect(authCalls).toBe(0);
    const invalid = await app.inject({ url: '/opcional', headers: as('token-invalido') });
    expect([invalid.statusCode, invalid.body]).toEqual([200, 'anonimo']);
    expect((await app.inject({ url: '/opcional', headers: as('user') })).body).toBe('u-user');
  });

  it('sem sessão: 401', async () => {
    const app = await policyApp();
    for (const url of ['/sessao', '/publicar']) {
      const res = await app.inject(url);
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('UNAUTHORIZED');
    }
  });

  it('"authenticated": qualquer sessão válida, com o principal disponível na rota', async () => {
    const app = await policyApp();
    const res = await app.inject({ url: '/sessao', headers: as('user') });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('u-user');
  });

  it('sem a permissão: 403 FORBIDDEN', async () => {
    const app = await policyApp();
    const res = await app.inject({ url: '/publicar', headers: as('user') });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
  });

  it('permissão administrativa sem segundo fator: 403 MFA_REQUIRED', async () => {
    const app = await policyApp();
    const res = await app.inject({ url: '/publicar', headers: as('editor') });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('MFA_REQUIRED');
  });

  it('permissão administrativa com segundo fator (aal2): permitido', async () => {
    const app = await policyApp();
    const res = await app.inject({ url: '/publicar', headers: as('editor-mfa') });
    expect(res.statusCode).toBe(200);
  });
});

describe('segurança HTTP', () => {
  it('envia cabeçalhos de segurança', async () => {
    const app = await buildTestApp();
    const res = await app.inject('/health');
    expect(res.headers['strict-transport-security']).toContain('max-age=63072000');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('CORS só para origens autorizadas', async () => {
    const app = await buildTestApp({
      config: testConfig({ corsOrigins: ['https://republica.cv'] }),
    });
    const allowed = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/proposals',
      headers: { origin: 'https://republica.cv', 'access-control-request-method': 'GET' },
    });
    const blocked = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/proposals',
      headers: { origin: 'https://site-falso.example', 'access-control-request-method': 'GET' },
    });
    expect(allowed.headers['access-control-allow-origin']).toBe('https://republica.cv');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('limita pedidos (429) no formato de erro, mas nunca /health', async () => {
    const app = await buildTestApp({
      config: testConfig({ rateLimit: { max: 2, timeWindow: '1 minute' } }),
    });
    const codes = [];
    // Pedidos inválidos (400) também contam: o limite aplica-se antes da validação.
    for (let i = 0; i < 3; i++) {
      codes.push((await app.inject('/api/v1/proposals?limit=0')).statusCode);
    }
    expect(codes).toEqual([400, 400, 429]);
    const limited = await app.inject('/api/v1/proposals?limit=0');
    expect(limited.json().error.code).toBe('RATE_LIMITED');
    for (let i = 0; i < 5; i++) expect((await app.inject('/health')).statusCode).toBe(200);
  });

  it('documentação OpenAPI só fora de produção', async () => {
    const dev = await buildTestApp();
    const prod = await buildTestApp({ config: testConfig({ appEnv: 'production' }) });
    expect((await dev.inject('/api/v1/docs/json')).statusCode).toBe(200);
    expect((await prod.inject('/api/v1/docs/json')).statusCode).toBe(404);
  });
});

describe('cursor', () => {
  const row = (id: string, day: number) => ({ id, publishedAt: new Date(Date.UTC(2026, 0, day)) });

  it('codifica e descodifica', () => {
    const cursor = { publishedAt: new Date('2026-10-01T10:00:00.000Z'), id: crypto.randomUUID() };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it('rejeita cursores inválidos', () => {
    expect(() => decodeCursor('lixo')).toThrow(ApiHttpError);
    expect(() => decodeCursor(Buffer.from('{"p":"x","i":"y"}').toString('base64url'))).toThrow(
      ApiHttpError,
    );
  });

  it('só devolve cursor quando há página seguinte', () => {
    const [a, b, c] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const rows = [row(a, 3), row(b, 2), row(c, 1)];
    expect(paginate(rows, 3).nextCursor).toBeNull();
    const { page, nextCursor } = paginate(rows, 2);
    expect(page.map((r) => r.id)).toEqual([a, b]);
    expect(nextCursor && decodeCursor(nextCursor).id).toBe(b);
  });

  it('gera a condição de desempate por id', () => {
    const id = crypto.randomUUID();
    const publishedAt = new Date('2026-10-01T00:00:00.000Z');
    expect(afterCursor(encodeCursor({ publishedAt, id }))).toEqual({
      OR: [{ publishedAt: { lt: publishedAt } }, { publishedAt, id: { lt: id } }],
    });
    expect(afterCursor(undefined)).toEqual({});
  });
});
