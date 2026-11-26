/**
 * Voluntariado (entrega 2.10) contra a BD real (desenvolvimento): perfil de voluntário de
 * qualquer conta, oportunidades criadas pela coordenação no seu território (e pela equipa
 * nacional), sugestões com o porquê, aviso aos compatíveis e candidaturas com consentimento.
 * As pessoas são contas de teste (DEMO); tudo o que o teste cria é apagado no fim (a
 * auditoria fica: é só de acrescento).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import type { AdminOpportunity, OpportunityMatch } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Voluntariado (integração)', () => {
  let db: Database;
  let app: App;
  const ana = randomUUID();
  const bruno = randomUUID();
  const coordenadora = randomUUID();
  const nacional = randomUUID();
  const principals = new Map<string, Principal>();
  const opportunities: string[] = [];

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
    return { status: res.statusCode, body: res.body ? res.json() : null };
  }

  /** Oportunidade criada e aberta por quem a gere. */
  async function openOpportunity(who: string, fields: object): Promise<AdminOpportunity> {
    const created = await call(who, 'POST', '/admin/volunteering/opportunities', {
      title: '[DEMO] Oportunidade de teste',
      description: '[DEMO] Descrição de teste.',
      areas: ['communication'],
      ...fields,
    });
    expect(created.status).toBe(201);
    opportunities.push(created.body.id);
    const opened = await call(
      who,
      'POST',
      `/admin/volunteering/opportunities/${created.body.id}/open`,
    );
    expect(opened.status).toBe(200);
    return opened.body;
  }
  const notificationsOf = (userId: string, type: string) =>
    db.notification.count({ where: { userId, type } });

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [ana, '[DEMO] Ana (teste do voluntariado)'],
      [bruno, '[DEMO] Bruno (teste do voluntariado)'],
      [coordenadora, '[DEMO] Coordenadora (teste do voluntariado)'],
      [nacional, '[DEMO] Equipa nacional (teste do voluntariado)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    const praia = await db.municipality.findUniqueOrThrow({ where: { slug: 'praia' } });
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    const user = [{ role: 'USER' as const }];
    principals.set('ana', { ...s, userId: ana, aal: 'aal1', roles: user });
    principals.set('bruno', { ...s, userId: bruno, aal: 'aal1', roles: user });
    principals.set('coordenadora', {
      ...s,
      userId: coordenadora,
      aal: 'aal2',
      roles: [...user, { role: 'LOCAL_COORDINATOR', scopeMunicipalityId: praia.id }],
    });
    principals.set('nacional', { ...s, userId: nacional, aal: 'aal2', roles: [{ role: 'ADMIN' }] });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    // As candidaturas caem com as oportunidades; os perfis com as contas.
    await db.volunteerOpportunity.deleteMany({ where: { id: { in: opportunities } } });
    const people = [ana, bruno, coordenadora, nacional];
    await db.notification.deleteMany({ where: { userId: { in: people } } });
    await db.user.deleteMany({ where: { id: { in: people } } });
    await app.close();
    await db.$disconnect();
  });

  it('qualquer conta regista o perfil; concelho ou diáspora, nunca os dois', async () => {
    expect((await call('ana', 'GET', '/me/volunteer')).body).toEqual({ profile: null });
    const both = await call('ana', 'PUT', '/me/volunteer', {
      areas: ['communication'],
      availability: ['weekend'],
      municipality: 'praia',
      diasporaCountry: 'PT',
    });
    expect(both.status).toBe(400);
    const saved = await call('ana', 'PUT', '/me/volunteer', {
      areas: ['communication', 'design'],
      skills: ['Fotografia'],
      availability: ['weekend'],
      municipality: 'praia',
    });
    expect(saved.body.profile).toMatchObject({
      areas: ['communication', 'design'],
      municipality: { slug: 'praia' },
      suggestions: true,
    });
  });

  it('a coordenação cria só no seu território; a equipa nacional também nacional', async () => {
    const sal = await call('coordenadora', 'POST', '/admin/volunteering/opportunities', {
      title: '[DEMO] Fora do território',
      description: 'x',
      areas: ['events'],
      municipality: 'sal',
    });
    expect(sal.status).toBe(400);
    expect(sal.body.error.details).toEqual([{ path: 'body.municipality', issue: 'out_of_scope' }]);
    const national = await call('coordenadora', 'POST', '/admin/volunteering/opportunities', {
      title: '[DEMO] Nacional',
      description: 'x',
      areas: ['events'],
    });
    expect(national.status).toBe(400);
    expect((await call('ana', 'POST', '/admin/volunteering/opportunities', {})).status).toBe(403);

    const mine = await openOpportunity('coordenadora', { municipality: 'praia' });
    const remote = await openOpportunity('nacional', { remote: true, areas: ['translation'] });
    const list = await call('coordenadora', 'GET', '/admin/volunteering/opportunities?limit=100');
    const ids = (list.body.data as AdminOpportunity[]).map((o) => o.id);
    expect(ids).toContain(mine.id);
    expect(ids).not.toContain(remote.id);
    expect(
      (await call('coordenadora', 'GET', `/admin/volunteering/opportunities/${remote.id}`)).status,
    ).toBe(404);
  });

  it('sugestões com o porquê; avisar os compatíveis uma vez, sem dizer quem', async () => {
    const o = await openOpportunity('coordenadora', {
      municipality: 'praia',
      skills: ['fotografia'],
      availability: ['weekend'],
    });
    const matches = await call('ana', 'GET', '/me/volunteer/matches');
    const found = (matches.body.data as OpportunityMatch[]).find((m) => m.opportunity.id === o.id);
    expect(found?.reasons).toEqual({
      areas: ['communication'],
      skills: ['fotografia'],
      availability: ['weekend'],
      place: 'same_municipality',
    });
    // Sem perfil, sem sugestões.
    expect((await call('bruno', 'GET', '/me/volunteer/matches')).body).toEqual({ data: [] });

    const notified = await call(
      'coordenadora',
      'POST',
      `/admin/volunteering/opportunities/${o.id}/notify-matches`,
    );
    expect(notified.body.notified).toBeGreaterThanOrEqual(1);
    expect(await notificationsOf(ana, 'volunteer.match')).toBeGreaterThanOrEqual(1);
    expect(await notificationsOf(bruno, 'volunteer.match')).toBe(0);
    const again = await call(
      'coordenadora',
      'POST',
      `/admin/volunteering/opportunities/${o.id}/notify-matches`,
    );
    expect(again.status).toBe(409);
  });

  it('candidatura só com consentimento; quem gere vê nome e concelho; aceitar avisa', async () => {
    const o = await openOpportunity('coordenadora', { municipality: 'praia' });
    const noConsent = await call('ana', 'POST', '/me/volunteer/applications', {
      opportunityId: o.id,
    });
    expect(noConsent.status).toBe(400);
    const applied = await call('ana', 'POST', '/me/volunteer/applications', {
      opportunityId: o.id,
      message: '[DEMO] Posso ajudar ao fim de semana.',
      consent: true,
    });
    expect(applied.status).toBe(201);
    expect(applied.body.status).toBe('pending');
    const twice = await call('ana', 'POST', '/me/volunteer/applications', {
      opportunityId: o.id,
      consent: true,
    });
    expect(twice.body.error.details).toEqual([{ path: 'opportunity', issue: 'already_applied' }]);
    expect(await notificationsOf(coordenadora, 'volunteer.applied')).toBe(1);

    const listed = await call(
      'coordenadora',
      'GET',
      `/admin/volunteering/opportunities/${o.id}/applications`,
    );
    const [application] = listed.body.data;
    expect(application).toMatchObject({
      displayName: '[DEMO] Ana (teste do voluntariado)',
      municipality: 'Praia',
      message: '[DEMO] Posso ajudar ao fim de semana.',
      status: 'pending',
    });
    expect(
      await db.auditLog.count({
        where: { entityId: o.id, action: 'volunteer_opportunity.applications' },
      }),
    ).toBe(1);

    await call('coordenadora', 'POST', `/admin/volunteering/applications/${application.id}/accept`);
    expect(await notificationsOf(ana, 'volunteer.accepted')).toBe(1);
    const mine = await call('ana', 'GET', '/me/volunteer/applications');
    expect(mine.body.data[0]).toMatchObject({ status: 'accepted', opportunity: { id: o.id } });

    // Fechada: já não aceita candidaturas.
    await call('coordenadora', 'POST', `/admin/volunteering/opportunities/${o.id}/close`);
    const closed = await call('bruno', 'POST', '/me/volunteer/applications', {
      opportunityId: o.id,
      consent: true,
    });
    expect(closed.body.error.details).toEqual([{ path: 'opportunity', issue: 'closed' }]);
    // Publicada não se apaga.
    expect(
      (await call('coordenadora', 'DELETE', `/admin/volunteering/opportunities/${o.id}`)).status,
    ).toBe(409);
  });
});
