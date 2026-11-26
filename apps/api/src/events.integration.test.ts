/**
 * Eventos e agenda (entrega 2.9) contra a BD real (desenvolvimento): a equipa cria,
 * publica, edita e cancela (com auditoria e aviso a quem se inscreveu); qualquer conta se
 * inscreve, com capacidade garantida mesmo com pedidos ao mesmo tempo, e eventos só para
 * membros. As pessoas são contas de teste (DEMO); a equipa é a editora DEMO do seed. Tudo o
 * que o teste cria é apagado no fim (a auditoria fica: é só de acrescento).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import type { AdminEvent, AgendaEvent } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

const HOUR = 60 * 60 * 1000;
const inHours = (h: number) => new Date(Date.now() + h * HOUR).toISOString();

describe.skipIf(!databaseUrl)('Eventos (integração)', () => {
  let db: Database;
  let app: App;
  let editorId = '';
  const ana = randomUUID();
  const bruno = randomUUID();
  const membro = randomUUID();
  const principals = new Map<string, Principal>();
  const events: string[] = [];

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
    return {
      status: res.statusCode,
      body: res.body && res.headers['content-type']?.includes('json') ? res.json() : null,
      raw: res.body,
      headers: res.headers,
    };
  }

  /** Um evento criado e publicado pela equipa (daqui a 2 dias, durante 2 horas). */
  async function publishedEvent(fields: object = {}): Promise<AdminEvent> {
    const created = await call('editora', 'POST', '/admin/events', {
      title: '[DEMO] Evento de teste da agenda',
      startsAt: inHours(48),
      endsAt: inHours(50),
      venue: '[DEMO] Sala de teste',
      ...fields,
    });
    expect(created.status).toBe(201);
    events.push(created.body.id);
    const published = await call('editora', 'POST', `/admin/events/${created.body.id}/publish`);
    expect(published.status).toBe(200);
    return published.body;
  }
  const notificationsOf = (userId: string, type: string) =>
    db.notification.findMany({ where: { userId, type }, select: { data: true } });

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [ana, '[DEMO] Ana (teste da agenda)'],
      [bruno, '[DEMO] Bruno (teste da agenda)'],
      [membro, '[DEMO] Membro (teste da agenda)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    editorId = (
      await db.userRole.findFirstOrThrow({
        where: { roleKey: 'EDITOR', revokedAt: null, user: { isDemo: true } },
      })
    ).userId;
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    const user = [{ role: 'USER' as const }];
    principals.set('ana', { ...s, userId: ana, aal: 'aal1', roles: user });
    principals.set('bruno', { ...s, userId: bruno, aal: 'aal1', roles: user });
    principals.set('membro', {
      ...s,
      userId: membro,
      aal: 'aal1',
      roles: [...user, { role: 'MEMBER' }],
    });
    principals.set('editora', { ...s, userId: editorId, aal: 'aal2', roles: [{ role: 'EDITOR' }] });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    // As inscrições caem com os eventos.
    await db.event.deleteMany({ where: { id: { in: events } } });
    await db.notification.deleteMany({ where: { userId: { in: [ana, bruno, membro] } } });
    await db.user.deleteMany({ where: { id: { in: [ana, bruno, membro] } } });
    await app.close();
    await db.$disconnect();
  });

  it('a equipa cria e publica; o público vê só os publicados; calendário com lembretes', async () => {
    // Só a equipa cria; regras do evento inteiro (termina depois de começar, local).
    expect((await call(null, 'POST', '/admin/events', {})).status).toBe(401);
    expect(
      (
        await call('ana', 'POST', '/admin/events', {
          title: 'x',
          startsAt: inHours(48),
          endsAt: inHours(50),
          venue: 'x',
        })
      ).status,
    ).toBe(403);
    const invalid = await call('editora', 'POST', '/admin/events', {
      title: '[DEMO] Inválido',
      startsAt: inHours(50),
      endsAt: inHours(48),
    });
    expect(invalid.status).toBe(400);

    const draft = await call('editora', 'POST', '/admin/events', {
      title: '[DEMO] Encontro de teste na Praia',
      summary: '[DEMO] Resumo; com vírgulas, e ponto e vírgula',
      startsAt: inHours(72),
      endsAt: inHours(74),
      venue: '[DEMO] Sala de teste',
      municipality: 'praia',
      capacity: 40,
    });
    expect(draft.status).toBe(201);
    events.push(draft.body.id);
    expect(draft.body).toMatchObject({ status: 'draft', registered: 0, spotsLeft: 40 });
    expect((await call(null, 'GET', `/events/${draft.body.slug}`)).status).toBe(404);

    const published = await call('editora', 'POST', `/admin/events/${draft.body.id}/publish`);
    expect(published.body).toMatchObject({ status: 'published', registration: 'open' });
    const list = await call(null, 'GET', '/events?municipality=praia&limit=100');
    const found = (list.body.data as AgendaEvent[]).find((e) => e.id === draft.body.id);
    expect(found).toMatchObject({
      municipality: { slug: 'praia' },
      capacity: 40,
      registration: 'open',
      me: null,
    });
    // Os que vêm aí por data de início.
    const starts = (list.body.data as AgendaEvent[]).map((e) => e.startsAt);
    expect([...starts].sort()).toEqual(starts);

    const ics = await call(null, 'GET', `/events/${draft.body.slug}/calendar.ics`);
    expect(ics.status).toBe(200);
    expect(ics.headers['content-type']).toContain('text/calendar');
    expect(ics.raw).toContain('BEGIN:VEVENT');
    expect(ics.raw).toContain('SUMMARY:[DEMO] Encontro de teste na Praia');
    expect(ics.raw).toContain('[DEMO] Resumo\\; com vírgulas\\, e ponto e vírgula');
    expect(ics.raw).toContain('TRIGGER:-P1D');
    expect(ics.raw).toContain('\r\n');

    const audit = await db.auditLog.findMany({
      where: { entityType: 'event', entityId: draft.body.id },
      select: { action: true, actorId: true },
    });
    expect(audit.map((a) => a.action).sort()).toEqual(['event.create', 'event.publish']);
    expect(audit.every((a) => a.actorId === editorId)).toBe(true);
  });

  it('inscrição: capacidade (também ao mesmo tempo), idempotente, cancelar e só membros', async () => {
    const event = await publishedEvent({ capacity: 1 });
    const first = await call('ana', 'PUT', `/me/events/${event.id}/registration`);
    expect(first.body).toEqual({ registered: true, registeredCount: 1, spotsLeft: 0 });
    // Outra vez: nada muda.
    expect((await call('ana', 'PUT', `/me/events/${event.id}/registration`)).body).toEqual(
      first.body,
    );
    const full = await call('bruno', 'PUT', `/me/events/${event.id}/registration`);
    expect(full.status).toBe(409);
    expect(full.body.error.details).toEqual([{ path: 'event', issue: 'full' }]);

    const cancelled = await call('ana', 'DELETE', `/me/events/${event.id}/registration`);
    expect(cancelled.body).toEqual({ registered: false, registeredCount: 0, spotsLeft: 1 });
    expect((await call('bruno', 'PUT', `/me/events/${event.id}/registration`)).status).toBe(200);
    const mine = await call('bruno', 'GET', '/me/events');
    expect((mine.body.data as AgendaEvent[]).map((e) => e.id)).toContain(event.id);
    const detail = await call('bruno', 'GET', `/events/${event.slug}`);
    expect(detail.body).toMatchObject({
      registration: 'full',
      me: { registered: true, eligible: true, reason: null },
    });

    // Dois pedidos ao mesmo tempo para o último lugar: só um entra.
    const race = await publishedEvent({ capacity: 1 });
    const results = await Promise.all(
      ['ana', 'bruno'].map((who) => call(who, 'PUT', `/me/events/${race.id}/registration`)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.eventRegistration.count({ where: { eventId: race.id } })).toBe(1);

    // Só membros: quem não é membro vê o motivo e não se inscreve.
    const members = await publishedEvent({ audience: 'members' });
    const refused = await call('ana', 'PUT', `/me/events/${members.id}/registration`);
    expect(refused.status).toBe(403);
    expect(refused.body.error.details).toEqual([{ path: 'event', issue: 'members_only' }]);
    expect((await call('ana', 'GET', `/events/${members.slug}`)).body.me).toEqual({
      registered: false,
      eligible: false,
      reason: 'members_only',
    });
    expect((await call('membro', 'PUT', `/me/events/${members.id}/registration`)).status).toBe(200);
  });

  it('mudar a hora avisa quem se inscreveu; cancelar avisa com o motivo e fecha', async () => {
    const event = await publishedEvent({ capacity: 10 });
    await call('ana', 'PUT', `/me/events/${event.id}/registration`);
    await call('bruno', 'PUT', `/me/events/${event.id}/registration`);

    // Só o título: ninguém é avisado. Outra hora: quem se inscreveu fica a saber.
    await call('editora', 'PATCH', `/admin/events/${event.id}`, {
      title: '[DEMO] Evento de teste (título novo)',
    });
    expect(await notificationsOf(ana, 'event.updated')).toHaveLength(0);
    const moved = await call('editora', 'PATCH', `/admin/events/${event.id}`, {
      startsAt: inHours(96),
      endsAt: inHours(98),
    });
    expect(moved.status).toBe(200);
    expect(await notificationsOf(ana, 'event.updated')).toEqual([
      {
        data: {
          eventSlug: event.slug,
          eventTitle: '[DEMO] Evento de teste (título novo)',
        },
      },
    ]);
    // Menos lugares do que inscritos: recusado.
    const below = await call('editora', 'PATCH', `/admin/events/${event.id}`, { capacity: 1 });
    expect(below.status).toBe(400);
    // Apagar um publicado não: cancela-se.
    expect((await call('editora', 'DELETE', `/admin/events/${event.id}`)).status).toBe(409);

    const cancel = await call('editora', 'POST', `/admin/events/${event.id}/cancel`, {
      reason: '[DEMO] Mau tempo',
    });
    expect(cancel.body).toMatchObject({ status: 'cancelled', registration: 'cancelled' });
    expect(await notificationsOf(bruno, 'event.cancelled')).toEqual([
      {
        data: {
          eventSlug: event.slug,
          eventTitle: '[DEMO] Evento de teste (título novo)',
          note: '[DEMO] Mau tempo',
        },
      },
    ]);
    const shown = await call(null, 'GET', `/events/${event.slug}`);
    expect(shown.body).toMatchObject({ status: 'cancelled', cancelReason: '[DEMO] Mau tempo' });
    const closed = await call('membro', 'PUT', `/me/events/${event.id}/registration`);
    expect(closed.body.error.details).toEqual([{ path: 'event', issue: 'cancelled' }]);
    expect(
      (await call('editora', 'PATCH', `/admin/events/${event.id}`, { title: 'x' })).status,
    ).toBe(409);
    const actions = await db.auditLog.findMany({
      where: { entityType: 'event', entityId: event.id },
      select: { action: true },
    });
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['event.update', 'event.cancel']),
    );

    // Um rascunho apaga-se.
    const draft = await call('editora', 'POST', '/admin/events', {
      title: '[DEMO] Rascunho',
      startsAt: inHours(48),
      endsAt: inHours(49),
      format: 'online',
    });
    events.push(draft.body.id);
    expect((await call('editora', 'DELETE', `/admin/events/${draft.body.id}`)).status).toBe(204);
  });

  it('inscritos no painel: só o nome público e a hora; ver fica na auditoria', async () => {
    const event = await publishedEvent();
    await call('ana', 'PUT', `/me/events/${event.id}/registration`);
    expect((await call('ana', 'GET', `/admin/events/${event.id}/attendees`)).status).toBe(403);
    const list = await call('editora', 'GET', `/admin/events/${event.id}/attendees`);
    expect(list.body.data).toEqual([
      { displayName: '[DEMO] Ana (teste da agenda)', registeredAt: expect.any(String) },
    ]);
    expect(
      await db.auditLog.count({
        where: { entityType: 'event', entityId: event.id, action: 'event.attendees' },
      }),
    ).toBe(1);
  });
});
