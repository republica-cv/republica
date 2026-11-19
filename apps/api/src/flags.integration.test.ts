/**
 * Feature flags contra a BD real (Supabase de desenvolvimento): uma flag criada só para o
 * teste, alterada pela API e apagada no fim. As flags do seed não são tocadas.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('feature flags (integração)', () => {
  let db: Database;
  let app: App;
  let adminId: string;
  const key = `teste.integracao-${Date.now()}`;

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      if (authorization !== 'Bearer admin') throw new ApiHttpError('UNAUTHORIZED');
      const principal: Principal = {
        userId: adminId,
        sessionId: '00000000-0000-4000-8000-000000000000',
        aal: 'aal2',
        roles: [{ role: 'ADMIN' }],
      };
      return principal;
    },
  };

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    adminId = (
      await db.userRole.findFirstOrThrow({
        where: {
          roleKey: { in: ['ADMIN', 'SUPER_ADMIN'] },
          revokedAt: null,
          user: { isDemo: true },
        },
      })
    ).userId;
    await db.featureFlag.create({ data: { key, description: '[DEMO] Flag de teste' } });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.featureFlag.deleteMany({ where: { key } });
    await app.close();
    await db.$disconnect();
  });

  it('as flags do seed chegam aos clientes como booleanos', async () => {
    const res = await app.inject('/api/v1/flags?platform=web');
    expect(res.statusCode).toBe(200);
    const flags = res.json().flags as Record<string, boolean>;
    expect(flags['pwa.install-prompt']).toBeTypeOf('boolean');
    expect(flags[key]).toBe(false);
  });

  it('ligar só para o mobile: muda a avaliação e fica na auditoria', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/flags/${key}`,
      headers: { authorization: 'Bearer admin' },
      payload: { enabled: true, rules: { platforms: ['ios', 'android'] } },
    });
    expect(res.statusCode).toBe(200);

    const web = (await app.inject('/api/v1/flags?platform=web')).json().flags;
    const ios = (await app.inject('/api/v1/flags?platform=ios')).json().flags;
    expect([web[key], ios[key]]).toEqual([false, true]);

    const entry = await db.auditLog.findFirst({
      where: { entityType: 'feature_flag', entityId: key },
      orderBy: { createdAt: 'desc' },
    });
    expect(entry).toMatchObject({
      actorId: adminId,
      action: 'feature_flag.update',
      before: { enabled: false, rules: {} },
      after: { enabled: true, rules: { platforms: ['ios', 'android'] } },
    });
  });
});
