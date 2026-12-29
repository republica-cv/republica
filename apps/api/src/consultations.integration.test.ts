/**
 * Consultas (entrega 2.7) contra a BD real (desenvolvimento): questionário com os quatro
 * tipos de pergunta, uma participação por pessoa, separação participação/resposta, fecho,
 * resultados e relatório depois de fechar, âmbito territorial (filiados do concelho) e
 * gestão no painel. As consultas são do Movimento Libertário (organização n.º 1), geridas
 * no painel dele por um editor da organização (3B.7); as regras da plataforma têm teste
 * próprio. As pessoas são contas de teste (DEMO); a gestão usa o editor DEMO do seed. Tudo
 * o que o teste cria é apagado no fim (a auditoria fica: é só de acrescento).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import type { AdminConsultation, Consultation } from '@republica/validation';
import { FIRST_ORGANIZATION_ID } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

const HOUR = 60 * 60 * 1000;
/** O painel do Movimento Libertário (as consultas sobre as propostas dele são dele). */
const BASE = '/console/organizations/libertario/consultations';

const QUESTIONS = [
  { kind: 'single_choice', prompt: '[DEMO] Concorda?', options: ['Sim', 'Em parte', 'Não'] },
  { kind: 'scale', prompt: '[DEMO] Prioridade?', scaleMinLabel: 'Baixa', scaleMaxLabel: 'Alta' },
  {
    kind: 'multiple_choice',
    prompt: '[DEMO] O que melhorar?',
    required: false,
    maxChoices: 2,
    options: ['Custo', 'Prazo', 'Indicadores'],
  },
  { kind: 'text', prompt: '[DEMO] Comentário', required: false },
] as const;

describe.skipIf(!databaseUrl)('consultas (integração)', () => {
  let db: Database;
  let app: App;
  const personId = randomUUID();
  const memberHere = randomUUID();
  const memberThere = randomUUID();
  const principals = new Map<string, Principal>();
  const created: string[] = [];
  let municipalities: { id: string; slug: string }[] = [];
  let proposal: { id: string; slug: string };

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

  async function draft(fields: object = {}): Promise<AdminConsultation> {
    const res = await call('editor', 'POST', BASE, {
      title: '[DEMO] Consulta de teste',
      closesAt: new Date(Date.now() + 2 * HOUR).toISOString(),
      questions: QUESTIONS,
      ...fields,
    });
    expect(res.status).toBe(201);
    created.push(res.body.id);
    return res.body;
  }
  async function open(fields: object = {}): Promise<AdminConsultation> {
    const c = await draft(fields);
    const res = await call('editor', 'POST', `${BASE}/${c.id}/publish`);
    expect(res.status).toBe(200);
    return res.body;
  }
  /** Respostas completas: 1.ª opção, escala, duas opções e um comentário. */
  function fullAnswers(c: AdminConsultation, text = '[DEMO] Um comentário') {
    const [choice, scale, multi, comment] = c.questions;
    return [
      { questionId: choice?.id, optionIds: [choice?.options[0]?.id] },
      { questionId: scale?.id, value: 4 },
      { questionId: multi?.id, optionIds: [multi?.options[0]?.id, multi?.options[2]?.id] },
      { questionId: comment?.id, text },
    ];
  }
  const answer = (who: string, id: string, answers: object[]) =>
    call(who, 'POST', `/me/consultations/${id}/answer`, { answers });

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    municipalities = await db.municipality.findMany({
      select: { id: true, slug: true },
      orderBy: { slug: 'asc' },
      take: 2,
    });
    proposal = await db.proposal.findFirstOrThrow({
      where: { isDemo: true, visibility: 'public', publishedAt: { not: null }, deletedAt: null },
      select: { id: true, slug: true },
    });
    for (const [id, name, municipality] of [
      [personId, '[DEMO] Pessoa (teste de consultas)', null],
      [memberHere, '[DEMO] Membro daqui (teste)', municipalities[0]?.id],
      [memberThere, '[DEMO] Membro de outro concelho (teste)', municipalities[1]?.id],
    ] as const) {
      await db.user.create({
        data: {
          id,
          isDemo: true,
          profile: { create: { displayName: name } },
          // Adesão aprovada ao Movimento Libertário (organização n.º 1, ADR-019).
          ...(municipality && {
            organizationMemberships: {
              create: {
                organizationId: FIRST_ORGANIZATION_ID,
                status: 'approved',
                municipalityId: municipality,
                isDemo: true,
              },
            },
          }),
        },
      });
    }
    const editorId = (
      await db.userRole.findFirstOrThrow({
        where: { roleKey: 'EDITOR', revokedAt: null, user: { isDemo: true } },
      })
    ).userId;
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    const member = [{ role: 'USER' as const }, { role: 'MEMBER' as const }];
    // Editor do Movimento Libertário (papel na organização, ADR-019).
    const orgEditor = [{ role: 'EDITOR' as const, scopeOrganizationId: FIRST_ORGANIZATION_ID }];
    principals.set('pessoa', { ...s, userId: personId, aal: 'aal1', roles: [{ role: 'USER' }] });
    principals.set('aqui', { ...s, userId: memberHere, aal: 'aal1', roles: member });
    principals.set('ali', { ...s, userId: memberThere, aal: 'aal1', roles: member });
    principals.set('editor', { ...s, userId: editorId, aal: 'aal2', roles: orgEditor });
    principals.set('editor-sem-mfa', { ...s, userId: editorId, aal: 'aal1', roles: orgEditor });
    // A equipa da plataforma: as consultas dela, sem organização.
    principals.set('plataforma', {
      ...s,
      userId: editorId,
      aal: 'aal2',
      roles: [{ role: 'EDITOR' }],
    });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    // Participações e respostas caem com as consultas; as adesões, com as contas.
    await db.consultation.deleteMany({ where: { id: { in: created } } });
    await db.user.deleteMany({ where: { id: { in: [personId, memberHere, memberThere] } } });
    await app.close();
    await db.$disconnect();
  });

  it('responder uma vez (validação por pergunta); resultados e relatório depois de fechar', async () => {
    const c = await open({ proposalId: proposal.id });
    const [choice, scale, multi, comment] = c.questions;

    // Pergunta obrigatória em falta, opção de outra pergunta, escolhas a mais.
    const missing = await answer('pessoa', c.id, [{ questionId: scale?.id, value: 3 }]);
    expect(missing.status).toBe(400);
    expect(missing.body.error.details).toEqual([
      { path: `body.answers.${choice?.id}`, issue: 'required' },
    ]);
    const wrong = await answer('pessoa', c.id, [
      { questionId: choice?.id, optionIds: [multi?.options[0]?.id] },
      { questionId: scale?.id, value: 3 },
    ]);
    expect(wrong.body.error.details).toEqual([
      { path: `body.answers.${choice?.id}`, issue: 'invalid' },
    ]);
    const many = await answer('pessoa', c.id, [
      { questionId: choice?.id, optionIds: [choice?.options[0]?.id] },
      { questionId: scale?.id, value: 3 },
      { questionId: multi?.id, optionIds: multi?.options.map((o) => o.id) },
    ]);
    expect(many.body.error.details).toEqual([
      { path: `body.answers.${multi?.id}`, issue: 'too_many' },
    ]);
    expect(await db.consultationParticipation.count({ where: { consultationId: c.id } })).toBe(0);

    const first = await answer('pessoa', c.id, fullAnswers(c));
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      participants: 1,
      results: null,
      me: { participated: true, eligible: true },
      proposal: { slug: proposal.slug },
    });
    expect(first.raw).not.toContain(personId);
    const again = await answer('pessoa', c.id, fullAnswers(c));
    expect(again.status).toBe(409);
    expect(again.body.error.details).toEqual([{ path: 'consultation', issue: 'already_answered' }]);
    // Só as obrigatórias: as opcionais ficam sem resposta.
    expect(
      (
        await answer('aqui', c.id, [
          { questionId: choice?.id, optionIds: [choice?.options[1]?.id] },
          { questionId: scale?.id, value: 2 },
        ])
      ).status,
    ).toBe(200);

    // Por proposta: aparece na lista filtrada.
    const listed = (await call(null, 'GET', `/consultations?proposalId=${proposal.id}&limit=100`))
      .body.data as Consultation[];
    expect(listed.map((x) => x.id)).toContain(c.id);

    // Antes de fechar: nada de relatório.
    expect((await call('editor', 'GET', `${BASE}/${c.id}/report`)).status).toBe(409);
    await call('editor', 'POST', `${BASE}/${c.id}/close`);
    const result = (await call(null, 'GET', `/consultations/${c.id}`)).body as Consultation;
    expect(result.phase).toBe('closed');
    const byQuestion = new Map(result.results?.map((r) => [r.questionId, r]));
    expect(byQuestion.get(choice?.id ?? '')).toMatchObject({
      answered: 2,
      options: [
        { optionId: choice?.options[0]?.id, count: 1 },
        { optionId: choice?.options[1]?.id, count: 1 },
        { optionId: choice?.options[2]?.id, count: 0 },
      ],
    });
    expect(byQuestion.get(scale?.id ?? '')).toMatchObject({ answered: 2, average: 3 });
    // Escolha múltipla: percentagens sobre quem participou.
    expect(byQuestion.get(multi?.id ?? '')?.answered).toBe(2);
    // Comentários: só quantos; o texto não é público.
    expect(byQuestion.get(comment?.id ?? '')?.answered).toBe(1);
    expect(JSON.stringify(result)).not.toContain('Um comentário');
    expect((await answer('ali', c.id, fullAnswers(c))).body.error.details).toEqual([
      { path: 'consultation', issue: 'closed' },
    ]);

    const report = await call('editor', 'GET', `${BASE}/${c.id}/report`);
    expect(report.status).toBe(200);
    expect(report.body.comments).toEqual([
      { questionId: comment?.id, texts: ['[DEMO] Um comentário'] },
    ]);
    expect(report.raw).not.toContain(personId);
    const actions = await db.auditLog.findMany({
      where: { entityType: 'consultation', entityId: c.id },
      select: { action: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(actions.map((a) => a.action)).toEqual([
      'consultation.create',
      'consultation.publish',
      'consultation.close',
      'consultation.report',
    ]);
  });

  it('separação: as respostas não têm ligação à pessoa nem entre si; hora arredondada', async () => {
    const c = await open();
    expect((await answer('pessoa', c.id, fullAnswers(c))).status).toBe(200);
    const columns = await db.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'consultation_answers'
      ORDER BY column_name`;
    expect(columns.map((x) => x.column_name)).toEqual([
      'consultation_id',
      'created_at',
      'id',
      'option_id',
      'question_id',
      'scale_value',
      'text',
    ]);
    const rows = await db.consultationAnswer.findMany({ where: { consultationId: c.id } });
    // Uma linha por resposta (escolha + escala + duas opções + comentário).
    expect(rows).toHaveLength(5);
    const parts = await db.consultationParticipation.findMany({ where: { consultationId: c.id } });
    for (const row of [...rows, ...parts]) expect(row.createdAt.getTime() % HOUR).toBe(0);

    const [choice, scale] = c.questions;
    // A BD recusa a opção de outra pergunta e duas coisas na mesma resposta.
    await expect(
      db.consultationAnswer.create({
        data: {
          consultationId: c.id,
          questionId: scale?.id ?? '',
          optionId: choice?.options[0]?.id ?? '',
        },
      }),
    ).rejects.toThrow();
    await expect(
      db.consultationAnswer.create({
        data: { consultationId: c.id, questionId: scale?.id ?? '', scaleValue: 3, text: 'x' },
      }),
    ).rejects.toThrow();
  });

  it('âmbito do concelho: só filiados com a filiação aprovada nesse concelho', async () => {
    const c = await open({
      audience: 'members',
      scope: 'municipality',
      scopeMunicipality: municipalities[0]?.slug,
    });
    const forPerson = (await call('pessoa', 'GET', `/consultations/${c.id}`)).body.me;
    expect(forPerson).toEqual({ participated: false, eligible: false, reason: 'members_only' });
    expect((await answer('pessoa', c.id, fullAnswers(c))).body.error.details).toEqual([
      { path: 'consultation', issue: 'members_only' },
    ]);
    expect((await call('ali', 'GET', `/consultations/${c.id}`)).body.me.reason).toBe(
      'out_of_scope',
    );
    expect((await answer('ali', c.id, fullAnswers(c))).status).toBe(403);
    expect((await answer('aqui', c.id, fullAnswers(c))).status).toBe(200);

    // Âmbito fora do nacional exige "só filiados"; ilha sem ilha indicada é recusada.
    const bad = await call('editor', 'POST', BASE, {
      title: '[DEMO] x',
      scope: 'island',
      questions: QUESTIONS,
    });
    expect(bad.status).toBe(400);
  });

  it('fecho automático; rascunhos não são públicos; painel e permissões', async () => {
    const c = await open();
    await db.consultation.update({
      where: { id: c.id },
      data: {
        publishedAt: new Date(Date.now() - 3 * HOUR),
        closesAt: new Date(Date.now() - 1000),
      },
    });
    expect((await call(null, 'GET', `/consultations/${c.id}`)).body.phase).toBe('closed');
    expect((await answer('pessoa', c.id, fullAnswers(c))).body.error.details).toEqual([
      { path: 'consultation', issue: 'closed' },
    ]);

    const hidden = await draft({ closesAt: null });
    expect((await call(null, 'GET', `/consultations/${hidden.id}`)).status).toBe(404);
    expect(
      (await call('editor', 'POST', `${BASE}/${hidden.id}/publish`)).body.error.details,
    ).toEqual([{ path: 'closesAt', issue: 'required' }]);
    // Uma pergunta de escolha com uma só opção é recusada.
    const invalid = await call('editor', 'PATCH', `${BASE}/${hidden.id}`, {
      questions: [{ kind: 'single_choice', prompt: 'x', options: ['Só uma'] }],
    });
    expect(invalid.status).toBe(400);
    const edited = await call('editor', 'PATCH', `${BASE}/${hidden.id}`, {
      title: '[DEMO] Editada',
      questions: [{ kind: 'text', prompt: '[DEMO] Diga-nos' }],
    });
    expect(edited.body).toMatchObject({ title: '[DEMO] Editada', questions: [{ kind: 'text' }] });
    expect((await call('editor', 'DELETE', `${BASE}/${hidden.id}`)).status).toBe(204);
    expect((await call('editor', 'PATCH', `${BASE}/${c.id}`, { title: 'x' })).status).toBe(409);

    // Sem papel na organização: não existe; com papel e sem o segundo fator: diz-se.
    expect((await call('pessoa', 'GET', BASE)).status).toBe(404);
    expect((await call('editor-sem-mfa', 'GET', BASE)).body.error.code).toBe('MFA_REQUIRED');
    // A equipa da plataforma não entra no painel da organização nem vê as consultas dela.
    expect((await call('plataforma', 'GET', BASE)).status).toBe(404);
    expect((await call('plataforma', 'GET', `/admin/consultations/${c.id}`)).status).toBe(404);
    expect((await call('editor', 'GET', '/admin/consultations')).status).toBe(403);
  });

  it('plataforma: abertas a qualquer conta, públicas e sem proposta; listadas à parte', async () => {
    const platform = (fields: object) =>
      call('plataforma', 'POST', '/admin/consultations', {
        title: '[DEMO] Consulta da plataforma',
        questions: QUESTIONS,
        ...fields,
      });
    for (const [fields, path] of [
      [{ audience: 'supporters' }, 'body.audience'],
      [{ visibility: 'internal' }, 'body.visibility'],
      [{ proposalId: proposal.id }, 'body.proposalId'],
    ] as const) {
      const res = await platform(fields);
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain(path);
    }
    const res = await platform({ closesAt: new Date(Date.now() + 2 * HOUR).toISOString() });
    expect(res.status).toBe(201);
    created.push(res.body.id);
    expect(
      (await call('plataforma', 'POST', `/admin/consultations/${res.body.id}/publish`)).status,
    ).toBe(200);
    const ofPlatform = (await call(null, 'GET', '/consultations?limit=100')).body
      .data as Consultation[];
    expect(ofPlatform.map((c) => c.id)).toContain(res.body.id);
    expect(ofPlatform.every((c) => c.organization === null)).toBe(true);
    const ofMovement = (await call(null, 'GET', '/consultations?organization=libertario&limit=100'))
      .body.data as Consultation[];
    expect(ofMovement.map((c) => c.id)).not.toContain(res.body.id);
    expect((await call(null, 'GET', '/consultations?organization=nao-existe')).status).toBe(404);
  });
});
