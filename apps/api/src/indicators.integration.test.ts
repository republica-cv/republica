/**
 * Observatório (entrega 3.1) contra a BD real (desenvolvimento): indicadores com fonte e
 * metodologia obrigatórias, histórico por período, publicação só com valores, CSV com a
 * fonte em cada linha, e gestão só de editores e analistas. As pessoas e os indicadores
 * são de teste (DEMO) e apagados no fim (a auditoria fica: é só de acrescento).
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

describe.skipIf(!databaseUrl)('Observatório (integração)', () => {
  let db: Database;
  let app: App;
  const analista = randomUUID();
  const membro = randomUUID();
  const principals = new Map<string, Principal>();
  const indicators: string[] = [];

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(
    who: string | null,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) {
    const res = await app.inject({
      method,
      url: `/api/v1${url}`,
      ...(who && { headers: { authorization: `Bearer ${who}` } }),
      ...(payload && { payload }),
    });
    const json = res.headers['content-type']?.toString().includes('json');
    return {
      status: res.statusCode,
      headers: res.headers,
      body: res.body && json ? res.json() : res.body,
    };
  }

  const base = {
    theme: 'unemployment',
    title: `[DEMO] Desemprego (teste ${Date.now().toString(36)})`,
    unit: '%',
    decimals: 1,
    sourceName: '[DEMO] Fonte fictícia, de teste',
    sourceUrl: 'https://example.org/dados',
    methodology: '[DEMO] Média anual de um inquérito fictício, só para testes automáticos.',
  };

  async function create(fields: object = {}) {
    const created = await call('analista', 'POST', '/admin/indicators', { ...base, ...fields });
    expect(created.status).toBe(201);
    indicators.push(created.body.id);
    return created.body as { id: string; slug: string };
  }

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [analista, '[DEMO] Analista (teste do Observatório)'],
      [membro, '[DEMO] Membro (teste do Observatório)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    principals.set('analista', {
      ...s,
      userId: analista,
      aal: 'aal2',
      roles: [{ role: 'ANALYST' }],
    });
    principals.set('membro', { ...s, userId: membro, aal: 'aal1', roles: [{ role: 'MEMBER' }] });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    // Os valores caem com os indicadores.
    await db.indicator.deleteMany({ where: { id: { in: indicators } } });
    await db.user.deleteMany({ where: { id: { in: [analista, membro] } } });
    await app.close();
    await db.$disconnect();
  });

  it('só editores e analistas gerem; sem fonte nem metodologia não se cria', async () => {
    expect((await call('membro', 'POST', '/admin/indicators', base)).status).toBe(403);
    expect((await call(null, 'GET', '/admin/indicators')).status).toBe(401);
    const noSource = await call('analista', 'POST', '/admin/indicators', {
      ...base,
      sourceUrl: 'http://example.org',
    });
    expect(noSource.status).toBe(400);
  });

  it('histórico por período; publicar só com valores; público com atual e anterior', async () => {
    const { id, slug } = await create();
    // Rascunho: fora do Observatório; publicar sem valores é recusado.
    expect((await call(null, 'GET', `/indicators/${slug}`)).status).toBe(404);
    const empty = await call('analista', 'POST', `/admin/indicators/${id}/publish`);
    expect(empty.status).toBe(400);
    expect(empty.body.error.details).toEqual([{ path: 'values', issue: 'required' }]);

    // Período na forma errada para um indicador anual.
    const wrong = await call('analista', 'PUT', `/admin/indicators/${id}/values`, {
      values: [{ period: '2023-03', value: 11 }],
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.details).toEqual([
      { path: 'body.values.0.period', issue: 'period_format' },
    ]);

    const saved = await call('analista', 'PUT', `/admin/indicators/${id}/values`, {
      values: [
        { period: '2023', value: 12.25, note: 'provisório, "revisto"' },
        { period: '2021', value: 14.5 },
        { period: '2022', value: 13 },
      ],
    });
    expect(saved.status).toBe(200);
    expect(saved.body.values.map((v: { period: string }) => v.period)).toEqual([
      '2021',
      '2022',
      '2023',
    ]);
    // Com valores, a frequência já não muda.
    const freq = await call('analista', 'PATCH', `/admin/indicators/${id}`, { frequency: 'month' });
    expect(freq.status).toBe(409);

    expect((await call('analista', 'POST', `/admin/indicators/${id}/publish`)).status).toBe(200);
    const list = await call(null, 'GET', '/indicators?theme=unemployment');
    const mine = list.body.data.find((i: { id: string }) => i.id === id);
    expect(mine).toMatchObject({
      source: { name: base.sourceName, url: base.sourceUrl },
      latest: { period: '2023', value: 12.25 },
      previous: { period: '2022', value: 13 },
      valuesCount: 3,
      isDemo: true,
    });

    // Relatório em PDF (ADR-018); um idioma automático cai no português.
    const pdf = await call(null, 'GET', `/indicators/${slug}/report.pdf?locale=fr`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(String(pdf.body)).toContain('/Lang (pt-PT)');
    expect((await call(null, 'GET', '/indicators/nao-existe/report.pdf')).status).toBe(404);

    // CSV: a fonte em cada linha; texto com vírgulas e aspas bem escapado.
    const csv = await call(null, 'GET', `/indicators/${slug}/values.csv`);
    expect(csv.headers['content-type']).toContain('text/csv');
    const lines = String(csv.body).trim().split('\r\n');
    expect(lines[0]).toBe('indicator,period,value,unit,source,source_url,note');
    expect(lines).toHaveLength(4);
    expect(lines[3]).toBe(
      `${slug},2023,12.25,%,"[DEMO] Fonte fictícia, de teste",https://example.org/dados,"provisório, ""revisto"""`,
    );
  });

  it('arquivar tira do Observatório; um publicado não se apaga, arquiva-se', async () => {
    const { id, slug } = await create({ theme: 'tourism', unit: 'visitantes', decimals: 0 });
    await call('analista', 'PUT', `/admin/indicators/${id}/values`, {
      values: [{ period: '2024', value: 1000 }],
    });
    await call('analista', 'POST', `/admin/indicators/${id}/publish`);
    expect((await call('analista', 'DELETE', `/admin/indicators/${id}`)).status).toBe(409);
    expect((await call('analista', 'POST', `/admin/indicators/${id}/archive`)).status).toBe(200);
    expect((await call(null, 'GET', `/indicators/${slug}`)).status).toBe(404);
    const audit = await db.auditLog.findMany({
      where: { entityType: 'indicator', entityId: id },
      select: { action: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit.map((a) => a.action)).toEqual([
      'indicator.create',
      'indicator.values',
      'indicator.publish',
      'indicator.archive',
    ]);

    // Um rascunho nunca publicado apaga-se.
    const draft = await create({ theme: 'water', unit: 'm³' });
    expect((await call('analista', 'DELETE', `/admin/indicators/${draft.id}`)).status).toBe(204);
  });
});
