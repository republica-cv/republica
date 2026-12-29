/**
 * Sondagens (entrega 2.6) contra a BD real (desenvolvimento): unicidade da resposta,
 * separação participação/resposta, fecho (manual e automático), resultados só quando
 * visíveis e gestão no painel. As da plataforma são para qualquer conta e públicas; as de
 * uma organização (3B.7, uma organização DEMO do teste) escolhem quem responde e quem as vê,
 * e gerem-se no painel dela. As pessoas que respondem são contas de teste (DEMO); a gestão
 * usa o editor DEMO do seed (para a auditoria). Tudo o que o teste cria é apagado no fim
 * (a auditoria fica: é só de acrescento).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import type { AdminPoll, Poll } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

const HOUR = 60 * 60 * 1000;
const isWholeHour = (d: Date) => d.getTime() % HOUR === 0;

describe.skipIf(!databaseUrl)('sondagens (integração)', () => {
  let db: Database;
  let app: App;
  const personId = randomUUID();
  const memberId = randomUUID();
  const supporterId = randomUUID();
  const principals = new Map<string, Principal>();
  const created: string[] = [];
  const run = Date.now().toString(36);
  const orgs: { id: string; slug: string }[] = [];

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
    return { status: res.statusCode, body: res.body ? res.json() : null, raw: res.body };
  }

  /** Rascunho criado no painel (pelo editor DEMO). */
  async function draft(fields: object = {}): Promise<AdminPoll> {
    const res = await call('editor', 'POST', '/admin/polls', {
      question: '[DEMO] Sondagem de teste',
      options: ['Opção A', 'Opção B', 'Opção C'],
      closesAt: new Date(Date.now() + 2 * HOUR).toISOString(),
      ...fields,
    });
    expect(res.status).toBe(201);
    created.push(res.body.id);
    return res.body;
  }
  async function open(fields: object = {}): Promise<AdminPoll> {
    const poll = await draft(fields);
    const res = await call('editor', 'POST', `/admin/polls/${poll.id}/publish`);
    expect(res.status).toBe(200);
    return res.body;
  }
  /** Ids das opções, por ordem ('' se faltar: o teste falha no pedido). */
  const optionIds = (poll: AdminPoll): [string, string, string] => [
    poll.options[0]?.id ?? '',
    poll.options[1]?.id ?? '',
    poll.options[2]?.id ?? '',
  ];
  const answer = (who: string, id: string, optionIds: string[]) =>
    call(who, 'POST', `/me/polls/${id}/answer`, { optionIds });

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [personId, '[DEMO] Pessoa (teste de sondagens)'],
      [memberId, '[DEMO] Membro (teste de sondagens)'],
      [supporterId, '[DEMO] Simpatizante (teste de sondagens)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    // Duas organizações DEMO: a do teste (com um filiado e um simpatizante) e outra.
    for (const name of ['sondagens', 'outra']) {
      orgs.push(
        await db.organization.create({
          data: {
            slug: `demo-${name}-${run}`,
            kind: 'association',
            name: `[DEMO] Associação ${name} ${run}`,
            status: 'verified',
            verifiedAt: new Date(),
            isDemo: true,
          },
          select: { id: true, slug: true },
        }),
      );
    }
    const municipalityId = (await db.municipality.findFirstOrThrow({ select: { id: true } })).id;
    await db.organizationMember.createMany({
      data: [
        {
          organizationId: orgs[0]?.id ?? '',
          userId: memberId,
          kind: 'member' as const,
          municipalityId,
        },
        { organizationId: orgs[0]?.id ?? '', userId: supporterId, kind: 'supporter' as const },
      ].map((m) => ({ ...m, status: 'approved' as const, isDemo: true })),
    });
    const editorId = (
      await db.userRole.findFirstOrThrow({
        where: { roleKey: 'EDITOR', revokedAt: null, user: { isDemo: true } },
      })
    ).userId;
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    principals.set('pessoa', { ...s, userId: personId, aal: 'aal1', roles: [{ role: 'USER' }] });
    principals.set('membro', {
      ...s,
      userId: memberId,
      aal: 'aal1',
      roles: [{ role: 'USER' }, { role: 'MEMBER' }],
    });
    principals.set('editor', { ...s, userId: editorId, aal: 'aal2', roles: [{ role: 'EDITOR' }] });
    principals.set('simpatizante', {
      ...s,
      userId: supporterId,
      aal: 'aal1',
      roles: [{ role: 'USER' }],
    });
    // A direção de cada organização DEMO (com o segundo fator).
    for (const [key, org] of [
      ['direcao', orgs[0]],
      ['direcao-outra', orgs[1]],
    ] as const) {
      principals.set(key, {
        ...s,
        userId: editorId,
        aal: 'aal2',
        roles: [{ role: 'ORG_ADMIN', scopeOrganizationId: org?.id ?? null }],
      });
    }
    principals.set('editor-sem-mfa', {
      ...s,
      userId: editorId,
      aal: 'aal1',
      roles: [{ role: 'EDITOR' }],
    });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    // As participações e respostas caem com as sondagens.
    await db.poll.deleteMany({ where: { id: { in: created } } });
    await db.organization.deleteMany({ where: { id: { in: orgs.map((o) => o.id) } } });
    await db.user.deleteMany({ where: { id: { in: [personId, memberId, supporterId] } } });
    await app.close();
    await db.$disconnect();
  });

  it('responder uma só vez; os resultados só aparecem depois de fechar', async () => {
    const poll = await open();
    const [a, b, c] = optionIds(poll);

    const before = (await call('pessoa', 'GET', `/polls/${poll.id}`)).body as Poll;
    expect(before).toMatchObject({
      phase: 'open',
      participants: 0,
      results: null,
      me: { participated: false, eligible: true },
    });

    const first = await answer('pessoa', poll.id, [a]);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ participants: 1, me: { participated: true } });
    // Por defeito (after_close), nem quem respondeu vê resultados enquanto está aberta.
    expect(first.body.results).toBeNull();
    // A resposta nunca devolve quem respondeu.
    expect(first.raw).not.toContain(personId);

    // Segunda resposta (mesma ou outra opção): recusada, nada muda.
    const again = await answer('pessoa', poll.id, [b]);
    expect(again.status).toBe(409);
    expect(again.body.error.details).toEqual([{ path: 'poll', issue: 'already_answered' }]);
    expect(await db.pollParticipation.count({ where: { pollId: poll.id } })).toBe(1);
    expect(await db.pollAnswer.count({ where: { pollId: poll.id } })).toBe(1);

    // Dois pedidos ao mesmo tempo: só um conta.
    const race = await Promise.all([
      answer('membro', poll.id, [b]),
      answer('membro', poll.id, [b]),
    ]);
    expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.pollParticipation.count({ where: { pollId: poll.id } })).toBe(2);
    expect(await db.pollAnswer.count({ where: { pollId: poll.id } })).toBe(2);

    // Sem sessão: vê a contagem de participantes, não resultados nem situação pessoal.
    const anonymous = (await call(null, 'GET', `/polls/${poll.id}`)).body as Poll;
    expect(anonymous).toMatchObject({ participants: 2, results: null, me: null });
    expect(
      (await call(null, 'POST', `/me/polls/${poll.id}/answer`, { optionIds: [a] })).status,
    ).toBe(401);

    // Fechar antes do prazo (auditado); depois, resultados para todos e respostas recusadas.
    const closed = await call('editor', 'POST', `/admin/polls/${poll.id}/close`);
    expect(closed.body).toMatchObject({ phase: 'closed', participants: 2 });
    const result = (await call(null, 'GET', `/polls/${poll.id}`)).body as Poll;
    expect(result.phase).toBe('closed');
    expect(result.results?.options).toEqual([
      { optionId: a, count: 1 },
      { optionId: b, count: 1 },
      { optionId: c, count: 0 },
    ]);
    const late = await answer('pessoa', poll.id, [a]);
    expect(late.status).toBe(409);
    expect(late.body.error.details).toEqual([{ path: 'poll', issue: 'closed' }]);
    expect((await call('editor', 'POST', `/admin/polls/${poll.id}/close`)).status).toBe(409);

    const actions = await db.auditLog.findMany({
      where: { entityType: 'poll', entityId: poll.id },
      select: { action: true, actorId: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(actions.map((a) => a.action)).toEqual(['poll.create', 'poll.publish', 'poll.close']);
    // Responder não fica na auditoria (nem quem respondeu).
    expect(actions.some((a) => a.actorId === personId || a.actorId === memberId)).toBe(false);
  });

  it('separação: a resposta não tem ligação à pessoa e a hora é arredondada', async () => {
    const poll = await open({ maxChoices: 2 });
    const [a, b] = optionIds(poll);
    expect((await answer('pessoa', poll.id, [a, b])).status).toBe(200);

    const columns = await db.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('poll_answers', 'poll_participations')
      ORDER BY table_name, column_name`;
    const of = (table: string) =>
      columns.filter((c) => c.table_name === table).map((c) => c.column_name);
    // Nenhuma coluna liga a resposta a uma pessoa ou a uma participação.
    expect(of('poll_answers')).toEqual(['created_at', 'id', 'option_id', 'poll_id']);
    expect(of('poll_participations')).toEqual(['created_at', 'id', 'poll_id', 'user_id']);

    const answers = await db.pollAnswer.findMany({ where: { pollId: poll.id } });
    const participations = await db.pollParticipation.findMany({ where: { pollId: poll.id } });
    expect(answers).toHaveLength(2);
    expect(participations).toHaveLength(1);
    for (const row of [...answers, ...participations])
      expect(isWholeHour(row.createdAt)).toBe(true);

    // A BD recusa uma hora exata (mesmo que alguém a tente gravar fora da API).
    await expect(
      db.pollAnswer.create({
        data: { pollId: poll.id, optionId: a, createdAt: new Date('2026-11-24T10:17:03.250Z') },
      }),
    ).rejects.toThrow();
    // E nunca uma opção de outra sondagem.
    const other = await open();
    await expect(
      db.pollAnswer.create({ data: { pollId: poll.id, optionId: optionIds(other)[0] } }),
    ).rejects.toThrow();
  });

  it('fecha sozinha na data de fecho; com after_answer, quem respondeu vê os resultados', async () => {
    const poll = await open({ resultsVisibility: 'after_answer' });
    const [a] = optionIds(poll);
    expect((await call('membro', 'GET', `/polls/${poll.id}`)).body.results).toBeNull();
    const mine = await answer('membro', poll.id, [a]);
    expect(mine.body.results.options[0]).toEqual({ optionId: a, count: 1 });
    // Quem não respondeu continua sem ver.
    expect((await call('pessoa', 'GET', `/polls/${poll.id}`)).body.results).toBeNull();

    // O tempo passa (simulado na BD): sem nenhuma tarefa agendada, já está fechada.
    await db.poll.update({
      where: { id: poll.id },
      data: { publishedAt: new Date(Date.now() - 3 * HOUR), closesAt: new Date(Date.now() - 1000) },
    });
    expect((await call(null, 'GET', `/polls/${poll.id}`)).body.phase).toBe('closed');
    const offline = await answer('pessoa', poll.id, [a]);
    expect(offline.status).toBe(409);
    expect(offline.body.error.details).toEqual([{ path: 'poll', issue: 'closed' }]);

    const openIds = (
      (await call(null, 'GET', '/polls?phase=open&limit=100')).body.data as Poll[]
    ).map((p) => p.id);
    const closedIds = (
      (await call(null, 'GET', '/polls?phase=closed&limit=100')).body.data as Poll[]
    ).map((p) => p.id);
    expect(openIds).not.toContain(poll.id);
    expect(closedIds).toContain(poll.id);
  });

  it('plataforma: para qualquer conta e públicas; opções inválidas; rascunhos não são públicos', async () => {
    for (const [fields, path] of [
      [{ audience: 'members' }, 'body.audience'],
      [{ visibility: 'internal' }, 'body.visibility'],
    ] as const) {
      const res = await call('editor', 'POST', '/admin/polls', {
        question: '[DEMO] x',
        options: ['A', 'B'],
        ...fields,
      });
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ path, issue: 'platform' }]);
    }
    const poll = await open({ maxChoices: 1 });
    const [a, b] = optionIds(poll);
    const tooMany = await answer('membro', poll.id, [a, b]);
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.details).toEqual([{ path: 'body.optionIds', issue: 'too_many' }]);
    const foreign = await answer('membro', poll.id, [randomUUID()]);
    expect(foreign.body.error.details).toEqual([{ path: 'body.optionIds', issue: 'invalid' }]);
    expect((await answer('membro', poll.id, [a])).status).toBe(200);
    const listed = (await call(null, 'GET', '/polls?limit=100')).body.data as Poll[];
    expect(listed.find((p) => p.id === poll.id)).toMatchObject({
      organization: null,
      audience: 'everyone',
      visibility: 'public',
    });

    const hidden = await draft();
    expect((await call(null, 'GET', `/polls/${hidden.id}`)).status).toBe(404);
    expect((await answer('pessoa', hidden.id, [optionIds(hidden)[0]])).status).toBe(404);
  });

  it('organização: a direção gere no painel dela; quem responde e quem vê, à escolha', async () => {
    const [org, other] = orgs;
    const BASE = `/console/organizations/${org?.slug}/polls`;
    const create = async (fields: object) => {
      const res = await call('direcao', 'POST', BASE, {
        question: '[DEMO] Sondagem da organização',
        options: ['Sim', 'Não'],
        closesAt: new Date(Date.now() + 2 * HOUR).toISOString(),
        ...fields,
      });
      expect(res.status).toBe(201);
      created.push(res.body.id);
      expect((await call('direcao', 'POST', `${BASE}/${res.body.id}/publish`)).status).toBe(200);
      return res.body as AdminPoll;
    };
    // Pública, para filiados e simpatizantes: todos a veem, só eles respondem.
    const open = await create({ audience: 'supporters' });
    // Interna, só para filiados: quem não é filiado nem a vê.
    const internal = await create({ audience: 'members', visibility: 'internal' });
    const first = (poll: AdminPoll, i = 0) => [poll.options[i]?.id ?? ''];
    const ids = async (who: string | null) =>
      (
        (await call(who, 'GET', `/polls?organization=${org?.slug}&limit=100`)).body.data as Poll[]
      ).map((p) => p.id);
    expect(await ids(null)).toContain(open.id);
    expect(await ids(null)).not.toContain(internal.id);
    expect(await ids('pessoa')).not.toContain(internal.id);
    expect(await ids('simpatizante')).not.toContain(internal.id);
    expect(await ids('membro')).toEqual(expect.arrayContaining([open.id, internal.id]));
    // Não aparecem com as da plataforma.
    const platform = (await call(null, 'GET', '/polls?limit=100')).body.data as Poll[];
    expect(platform.map((p) => p.id)).not.toContain(open.id);

    const one = (await call('pessoa', 'GET', `/polls/${open.id}`)).body as Poll;
    expect(one).toMatchObject({
      organization: { slug: org?.slug },
      audience: 'supporters',
      visibility: 'public',
      me: { participated: false, eligible: false },
    });
    const refused = await answer('pessoa', open.id, first(open));
    expect(refused.status).toBe(403);
    expect(refused.body.error.details).toEqual([{ path: 'poll', issue: 'members_only' }]);
    expect((await answer('simpatizante', open.id, first(open))).status).toBe(200);
    expect((await call('pessoa', 'GET', `/polls/${internal.id}`)).status).toBe(404);
    expect((await answer('simpatizante', internal.id, first(internal))).status).toBe(404);
    expect((await answer('membro', internal.id, first(internal, 1))).status).toBe(200);

    // Cada painel só vê as do seu dono.
    expect((await call('direcao-outra', 'GET', BASE)).status).toBe(404);
    const otherBase = `/console/organizations/${other?.slug}/polls`;
    expect((await call('direcao-outra', 'GET', `${otherBase}/${open.id}`)).status).toBe(404);
    expect((await call('editor', 'GET', `/admin/polls/${open.id}`)).status).toBe(404);
    expect((await call('editor', 'GET', BASE)).status).toBe(404);
    const mine = (await call('direcao', 'GET', `${BASE}?limit=100`)).body.data as AdminPoll[];
    expect(mine.map((p) => p.id)).toEqual(expect.arrayContaining([open.id, internal.id]));

    // Organização suspensa: o painel só lê; o público deixa de a ver.
    await db.organization.update({ where: { id: org?.id ?? '' }, data: { status: 'suspended' } });
    try {
      const blocked = await call('direcao', 'POST', BASE, {
        question: '[DEMO] x',
        options: ['A', 'B'],
      });
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.details).toEqual([{ path: 'organization', issue: 'suspended' }]);
      expect((await call('direcao', 'GET', BASE)).status).toBe(200);
      expect((await call(null, 'GET', `/polls/${open.id}`)).status).toBe(404);
    } finally {
      await db.organization.update({ where: { id: org?.id ?? '' }, data: { status: 'verified' } });
    }
  });

  it('painel: editar só rascunhos, publicar com prazo válido, apagar rascunhos; permissões', async () => {
    expect((await call('pessoa', 'GET', '/admin/polls')).status).toBe(403);
    const noMfa = await call('editor-sem-mfa', 'GET', '/admin/polls');
    expect(noMfa.body.error.code).toBe('MFA_REQUIRED');

    const poll = await draft({ closesAt: null, description: '[DEMO] Descrição' });
    expect(poll).toMatchObject({ status: 'draft', phase: 'draft', closesAt: null });

    // Sem data de fecho, ou com prazo curto demais, não se publica.
    const missing = await call('editor', 'POST', `/admin/polls/${poll.id}/publish`);
    expect(missing.body.error.details).toEqual([{ path: 'closesAt', issue: 'required' }]);
    await call('editor', 'PATCH', `/admin/polls/${poll.id}`, {
      closesAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    const soon = await call('editor', 'POST', `/admin/polls/${poll.id}/publish`);
    expect(soon.body.error.details).toEqual([{ path: 'closesAt', issue: 'too_soon' }]);

    // Editar o rascunho: opções substituídas, descrição retirada; escolhas a mais recusadas.
    const edited = await call('editor', 'PATCH', `/admin/polls/${poll.id}`, {
      options: ['Sim', 'Não'],
      description: '',
      closesAt: new Date(Date.now() + 3 * HOUR).toISOString(),
    });
    expect(edited.body.options.map((o: { label: string }) => o.label)).toEqual(['Sim', 'Não']);
    expect(edited.body.description).toBeNull();
    const choices = await call('editor', 'PATCH', `/admin/polls/${poll.id}`, { maxChoices: 3 });
    expect(choices.body.error.details).toEqual([{ path: 'body.maxChoices', issue: 'too_many' }]);
    expect(
      (await call('editor', 'POST', '/admin/polls', { question: 'x', options: ['A', 'a'] })).status,
    ).toBe(400);

    const published = await call('editor', 'POST', `/admin/polls/${poll.id}/publish`);
    expect(published.body).toMatchObject({ status: 'published', phase: 'open', results: null });
    // Publicada: pergunta e opções fixas; não se apaga nem se volta a publicar.
    const locked = await call('editor', 'PATCH', `/admin/polls/${poll.id}`, { question: 'Outra' });
    expect(locked.body.error.details).toEqual([{ path: 'poll', issue: 'locked' }]);
    expect((await call('editor', 'DELETE', `/admin/polls/${poll.id}`)).status).toBe(409);
    expect((await call('editor', 'POST', `/admin/polls/${poll.id}/publish`)).status).toBe(409);

    const listed = (await call('editor', 'GET', '/admin/polls?phase=open&limit=100')).body
      .data as AdminPoll[];
    expect(listed.map((p) => p.id)).toContain(poll.id);

    const scrap = await draft();
    expect((await call('editor', 'DELETE', `/admin/polls/${scrap.id}`)).status).toBe(204);
    expect(await db.poll.count({ where: { id: scrap.id } })).toBe(0);
    const deletion = await db.auditLog.findFirst({
      where: { entityType: 'poll', entityId: scrap.id, action: 'poll.delete' },
    });
    expect(deletion).not.toBeNull();
  });
});
