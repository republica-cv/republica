/**
 * Território e Diáspora (entrega 3.3) contra a BD real (desenvolvimento): núcleos geridos
 * pela equipa e pela coordenação regional (só nas suas ilhas), comunidades da diáspora só
 * da equipa nacional, sem pessoas (funções e email genérico), publicar e arquivar.
 * Tudo o que o teste cria é apagado no fim (a auditoria fica).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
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

describe.skipIf(!databaseUrl)('Território e Diáspora (integração)', () => {
  let db: Database;
  let app: App;
  const nacional = randomUUID();
  const regional = randomUUID();
  const membro = randomUUID();
  const principals = new Map<string, Principal>();
  const chapters: string[] = [];
  const communities: string[] = [];
  const tag = Date.now().toString(36);

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(
    who: string | null,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) {
    const res = await app.inject({
      method,
      url: `/api/v1${url}`,
      ...(who && { headers: { authorization: `Bearer ${who}` } }),
      ...(payload && { payload }),
    });
    return { status: res.statusCode, body: res.body ? res.json() : null };
  }

  async function createChapter(who: string, fields: object) {
    const res = await call(who, 'POST', '/admin/territory/chapters', {
      name: `[DEMO] Núcleo ${tag}`,
      functions: ['Coordenação', 'Comunicação'],
      email: 'nucleo.demo@example.org',
      ...fields,
    });
    if (res.status === 201) chapters.push(res.body.id);
    return res;
  }

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [nacional, '[DEMO] Equipa nacional (teste do território)'],
      [regional, '[DEMO] Coordenação de Santiago (teste)'],
      [membro, '[DEMO] Membro (teste do território)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    const santiago = await db.region.findUniqueOrThrow({ where: { slug: 'santiago' } });
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    principals.set('nacional', { ...s, userId: nacional, aal: 'aal2', roles: [{ role: 'ADMIN' }] });
    principals.set('regional', {
      ...s,
      userId: regional,
      aal: 'aal2',
      roles: [{ role: 'REGIONAL_ADMIN', scopeRegionId: santiago.id }],
    });
    principals.set('membro', { ...s, userId: membro, aal: 'aal1', roles: [{ role: 'MEMBER' }] });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.localChapter.deleteMany({ where: { id: { in: chapters } } });
    await db.diasporaCommunity.deleteMany({ where: { id: { in: communities } } });
    await db.user.deleteMany({ where: { id: { in: [nacional, regional, membro] } } });
    await app.close();
    await db.$disconnect();
  });

  it('a coordenação regional só cria e vê núcleos das suas ilhas', async () => {
    expect((await createChapter('membro', { municipality: 'praia' })).status).toBe(403);
    const outside = await createChapter('regional', { municipality: 'sal' });
    expect(outside.status).toBe(400);
    expect(outside.body.error.details).toEqual([
      { path: 'body.municipality', issue: 'out_of_scope' },
    ]);
    const repeated = await createChapter('regional', {
      municipality: 'praia',
      functions: ['Coordenação', 'coordenação'],
    });
    expect(repeated.status).toBe(400);

    const praia = await createChapter('regional', { municipality: 'praia' });
    expect(praia.status).toBe(201);
    expect(praia.body).toMatchObject({
      status: 'draft',
      municipality: { slug: 'praia' },
      region: { slug: 'santiago' },
      functions: ['Coordenação', 'Comunicação'],
    });
    const sal = await createChapter('nacional', { municipality: 'sal' });
    expect(sal.status).toBe(201);

    const mine = await call('regional', 'GET', '/admin/territory/chapters');
    const ids = mine.body.data.map((c: { id: string }) => c.id);
    expect(ids).toContain(praia.body.id);
    expect(ids).not.toContain(sal.body.id);
    expect((await call('regional', 'GET', `/admin/territory/chapters/${sal.body.id}`)).status).toBe(
      404,
    );
  });

  it('publicar mostra no território; arquivar tira; publicado não se apaga', async () => {
    const created = await createChapter('regional', {
      municipality: 'praia',
      name: `[DEMO] Núcleo público ${tag}`,
    });
    const { id, slug } = created.body as { id: string; slug: string };
    expect((await call(null, 'GET', `/territory/chapters/${slug}`)).status).toBe(404);
    expect((await call('regional', 'POST', `/admin/territory/chapters/${id}/publish`)).status).toBe(
      200,
    );

    const detail = await call(null, 'GET', `/territory/chapters/${slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({
      email: 'nucleo.demo@example.org',
      functions: ['Coordenação', 'Comunicação'],
      events: expect.any(Array),
      proposals: expect.any(Array),
      opportunities: expect.any(Array),
    });
    const praiaList = await call(
      null,
      'GET',
      '/territory/chapters?region=santiago&municipality=praia',
    );
    expect(praiaList.body.data.map((c: { id: string }) => c.id)).toContain(id);
    // Um concelho de outra ilha não dá os núcleos da ilha pedida.
    const mismatch = await call(
      null,
      'GET',
      '/territory/chapters?region=santiago&municipality=sal',
    );
    expect(mismatch.body.data).toEqual([]);
    const summary = await call(null, 'GET', '/territory/summary');
    const santiago = summary.body.regions.find((r: { slug: string }) => r.slug === 'santiago');
    expect(
      santiago.municipalities.find((m: { slug: string }) => m.slug === 'praia').chapters,
    ).toBeGreaterThan(0);

    expect((await call('regional', 'DELETE', `/admin/territory/chapters/${id}`)).status).toBe(409);
    expect((await call('regional', 'POST', `/admin/territory/chapters/${id}/archive`)).status).toBe(
      200,
    );
    expect((await call(null, 'GET', `/territory/chapters/${slug}`)).status).toBe(404);

    const audit = await db.auditLog.findMany({
      where: { entityType: 'local_chapter', entityId: id },
      select: { action: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit.map((a) => a.action)).toEqual([
      'chapter.create',
      'chapter.publish',
      'chapter.archive',
    ]);
  });

  it('comunidades da diáspora: só a equipa nacional; públicas por país', async () => {
    const body = {
      name: `[DEMO] Comunidade em Lisboa ${tag}`,
      country: 'PT',
      email: 'lisboa.demo@example.org',
      functions: ['Coordenação'],
    };
    expect((await call('regional', 'POST', '/admin/diaspora/communities', body)).status).toBe(403);
    const created = await call('nacional', 'POST', '/admin/diaspora/communities', body);
    expect(created.status).toBe(201);
    communities.push(created.body.id);
    await call('nacional', 'POST', `/admin/diaspora/communities/${created.body.id}/publish`);

    const list = await call(null, 'GET', '/diaspora/communities?country=PT');
    expect(list.body.data.map((c: { id: string }) => c.id)).toContain(created.body.id);
    const summary = await call(null, 'GET', '/territory/summary');
    expect(summary.body.diaspora.countries).toContain('PT');
  });
});
