/**
 * Apoios (entrega 2.3) contra a BD real (desenvolvimento): um utilizador local de teste
 * (DEMO) apoia uma proposta pública do seed; um rascunho de teste não se pode apoiar.
 * Tudo o que o teste cria é apagado no fim (os apoios caem em cascata).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { PUBLIC_PROPOSAL_STATUSES } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('apoios (integração)', () => {
  let db: Database;
  let app: App;
  let proposal: { id: string; slug: string };
  let draftId: string;
  const userId = randomUUID();

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      if (authorization !== 'Bearer pessoa') throw new ApiHttpError('UNAUTHORIZED');
      const principal: Principal = {
        userId,
        sessionId: '00000000-0000-4000-8000-000000000000',
        aal: 'aal1',
        roles: [{ role: 'USER' }],
      };
      return principal;
    },
  };

  const call = async (
    method: 'GET' | 'PUT' | 'DELETE',
    id: string,
    who: string | null = 'pessoa',
  ) => {
    const res = await app.inject({
      method,
      url: `/api/v1/me/endorsements/proposals/${id}`,
      ...(who && { headers: { authorization: `Bearer ${who}` } }),
    });
    return { status: res.statusCode, body: res.json() };
  };

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    proposal = await db.proposal.findFirstOrThrow({
      where: {
        visibility: 'public',
        deletedAt: null,
        publishedAt: { not: null },
        status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
      },
      select: { id: true, slug: true },
    });
    await db.user.create({
      data: {
        id: userId,
        isDemo: true,
        profile: { create: { displayName: '[DEMO] Apoiante (teste)' } },
        roles: { create: { roleKey: 'USER' } },
      },
    });
    draftId = (
      await db.proposal.create({
        data: {
          slug: `rascunho-apoios-${Date.now()}`,
          title: '[DEMO] Rascunho (teste de apoios)',
          summary: '[DEMO]',
          problem: '[DEMO]',
          diagnosis: '[DEMO]',
          objective: '[DEMO]',
          solution: '[DEMO]',
          beneficiaries: '[DEMO]',
          sector: 'teste',
          authorId: userId,
          isDemo: true,
        },
        select: { id: true },
      })
    ).id;
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.proposal.deleteMany({ where: { id: draftId } });
    await db.user.deleteMany({ where: { id: userId } });
    await app.close();
    await db.$disconnect();
  });

  it('apoiar e retirar: idempotentes, com a contagem certa (também na lista pública)', async () => {
    const before = await call('GET', proposal.id);
    expect(before.body.endorsed).toBe(false);
    const base = before.body.supportCount as number;

    expect((await call('PUT', proposal.id)).body).toEqual({
      endorsed: true,
      supportCount: base + 1,
    });
    expect((await call('PUT', proposal.id)).body).toEqual({
      endorsed: true,
      supportCount: base + 1,
    });

    const detail = await app.inject(`/api/v1/proposals/${proposal.slug}`);
    expect(detail.json().supportCount).toBe(base + 1);
    // Só a contagem é pública: nada sobre quem apoiou.
    expect(detail.body).not.toContain(userId);

    expect((await call('DELETE', proposal.id)).body).toEqual({
      endorsed: false,
      supportCount: base,
    });
    expect((await call('DELETE', proposal.id)).body).toEqual({
      endorsed: false,
      supportCount: base,
    });
  });

  it('rascunhos e propostas inexistentes: 404; sem sessão: 401', async () => {
    expect((await call('PUT', draftId)).status).toBe(404);
    expect((await call('GET', randomUUID())).status).toBe(404);
    expect((await call('PUT', proposal.id, null)).status).toBe(401);
    expect(await db.endorsement.count({ where: { userId } })).toBe(0);
  });
});
