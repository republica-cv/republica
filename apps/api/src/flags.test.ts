/**
 * Feature flags: avaliação por contexto, cache e gestão (com uma BD falsa em memória).
 * A integração com a BD real está em flags.integration.test.ts.
 */
import type { Principal } from '@republica/auth';
import type { Database } from '@republica/database';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp, testConfig } from './test-helpers.ts';

type Row = { key: string; description: string; enabled: boolean; rules: unknown; updatedAt: Date };

const PRINCIPALS: Record<string, Principal> = {
  member: { userId: 'u-member', sessionId: 's1', aal: 'aal1', roles: [{ role: 'MEMBER' }] },
  admin: { userId: 'u-admin', sessionId: 's2', aal: 'aal1', roles: [{ role: 'ADMIN' }] },
  'admin-mfa': { userId: 'u-admin', sessionId: 's3', aal: 'aal2', roles: [{ role: 'ADMIN' }] },
};
const fakeAuth: AuthService = {
  async authenticate(authorization) {
    const principal = PRINCIPALS[authorization?.replace('Bearer ', '') ?? ''];
    if (!principal) throw new ApiHttpError('UNAUTHORIZED');
    return principal;
  },
};

let rows: Row[];
let audits: Record<string, unknown>[];

function fakeDb(): Database {
  const pick = (r: Row) => ({ ...r });
  const db = {
    featureFlag: {
      findMany: async () => rows.map(pick),
      findUnique: async ({ where }: { where: { key: string } }) => {
        const row = rows.find((r) => r.key === where.key);
        return row ? pick(row) : null;
      },
      update: async ({ where, data }: { where: { key: string }; data: Partial<Row> }) => {
        const row = rows.find((r) => r.key === where.key);
        if (!row) throw new Error('não existe');
        Object.assign(row, data, { updatedAt: new Date('2026-11-19T12:00:00Z') });
        return pick(row);
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => audits.push(data),
    },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };
  return db as unknown as Database;
}

const at = new Date('2026-11-01T00:00:00Z');
beforeEach(() => {
  audits = [];
  rows = [
    { key: 'agora', description: 'Ágora', enabled: false, rules: {}, updatedAt: at },
    { key: 'pwa.install-prompt', description: 'PWA', enabled: true, rules: {}, updatedAt: at },
    {
      key: 'so-mobile',
      description: 'Só no mobile',
      enabled: true,
      rules: { platforms: ['ios', 'android'] },
      updatedAt: at,
    },
    {
      key: 'so-admin',
      description: 'Só para a administração',
      enabled: true,
      rules: { roles: ['ADMIN'] },
      updatedAt: at,
    },
    {
      key: 'so-staging',
      description: 'Só em staging',
      enabled: true,
      rules: { environments: ['staging'] },
      updatedAt: at,
    },
    {
      key: 'estragada',
      description: 'Regras inválidas',
      enabled: true,
      rules: { platforms: 'ios' },
      updatedAt: at,
    },
  ];
});

const app = (appEnv: 'test' | 'staging' = 'test') =>
  buildTestApp({ db: fakeDb(), auth: fakeAuth, config: testConfig({ appEnv }) });
const as = (token: string) => ({ authorization: `Bearer ${token}` });

describe('GET /api/v1/flags', () => {
  it('anónimo: só chave → ligada, em cache pública curta', async () => {
    const res = await (await app()).inject('/api/v1/flags?platform=web');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      flags: {
        agora: false,
        'pwa.install-prompt': true,
        'so-mobile': false,
        'so-admin': false,
        'so-staging': false,
        estragada: false,
      },
    });
    expect(res.headers['cache-control']).toMatch(/^public, max-age=60/);
    expect(res.headers.vary).toMatch(/Authorization/);
    // Nunca expõe regras nem descrições.
    expect(res.body).not.toMatch(/platforms|description|Ágora/);
  });

  it('plataforma e ambiente do servidor', async () => {
    const mobile = await (await app()).inject('/api/v1/flags?platform=android');
    expect(mobile.json().flags['so-mobile']).toBe(true);
    const staging = await (await app('staging')).inject('/api/v1/flags');
    expect(staging.json().flags['so-staging']).toBe(true);
    const bad = await (await app()).inject('/api/v1/flags?platform=nintendo');
    expect(bad.statusCode).toBe(400);
  });

  it('com sessão: papéis desta sessão (admin só com MFA) e resposta privada', async () => {
    const server = await app();
    const noMfa = await server.inject({ url: '/api/v1/flags', headers: as('admin') });
    expect(noMfa.json().flags['so-admin']).toBe(false);
    const mfa = await server.inject({ url: '/api/v1/flags', headers: as('admin-mfa') });
    expect(mfa.json().flags['so-admin']).toBe(true);
    expect(mfa.headers['cache-control']).toBe('private, no-store');
    // Token inválido: anónimo, sem erro.
    const invalid = await server.inject({ url: '/api/v1/flags', headers: as('expirado') });
    expect([invalid.statusCode, invalid.json().flags['so-admin']]).toEqual([200, false]);
  });
});

describe('gestão /api/v1/admin/flags', () => {
  it('exige feature_flag:manage com MFA', async () => {
    const server = await app();
    expect((await server.inject('/api/v1/admin/flags')).statusCode).toBe(401);
    const member = await server.inject({ url: '/api/v1/admin/flags', headers: as('member') });
    expect(member.statusCode).toBe(403);
    const noMfa = await server.inject({ url: '/api/v1/admin/flags', headers: as('admin') });
    expect(noMfa.json().error.code).toBe('MFA_REQUIRED');
    const patch = await server.inject({
      method: 'PATCH',
      url: '/api/v1/admin/flags/agora',
      headers: as('member'),
      payload: { enabled: true },
    });
    expect(patch.statusCode).toBe(403);
    expect(rows[0]?.enabled).toBe(false);
  });

  it('lista com regras (inválidas aparecem vazias)', async () => {
    const res = await (
      await app()
    ).inject({ url: '/api/v1/admin/flags', headers: as('admin-mfa') });
    expect(res.statusCode).toBe(200);
    const data = res.json().data as { key: string; rules: object }[];
    expect(data.find((f) => f.key === 'so-mobile')?.rules).toEqual({
      platforms: ['ios', 'android'],
    });
    expect(data.find((f) => f.key === 'estragada')?.rules).toEqual({});
  });

  it('alterar: valida, aplica e regista na auditoria (antes e depois)', async () => {
    const server = await app();
    const patch = (key: string, payload: object) =>
      server.inject({
        method: 'PATCH',
        url: `/api/v1/admin/flags/${key}`,
        headers: as('admin-mfa'),
        payload,
      });

    expect((await patch('agora', {})).statusCode).toBe(400);
    expect((await patch('agora', { rules: { percentage: 150 } })).statusCode).toBe(400);
    expect((await patch('agora', { rules: { extra: true } })).statusCode).toBe(400);
    expect((await patch('nao-existe', { enabled: true })).statusCode).toBe(404);
    expect(audits).toHaveLength(0);

    const res = await patch('agora', { enabled: true, rules: { percentage: 10 } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ key: 'agora', enabled: true, rules: { percentage: 10 } });
    expect(audits).toEqual([
      expect.objectContaining({
        actorId: 'u-admin',
        action: 'feature_flag.update',
        entityType: 'feature_flag',
        entityId: 'agora',
        before: { enabled: false, rules: {} },
        after: { enabled: true, rules: { percentage: 10 } },
      }),
    ]);
  });
});
