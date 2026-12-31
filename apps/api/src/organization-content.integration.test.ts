/**
 * Conteúdo por organização (3B.8c-1) contra a BD real (desenvolvimento): as propostas, as
 * notícias e os documentos de cada organização geridos no painel dela. A direção e os editores
 * da organização escrevem e publicam; os filiados escrevem propostas e enviam-nas para revisão;
 * quem não é da organização não as vê (404). As listas públicas filtram por organização e
 * escondem as das organizações suspensas. Organizações e pessoas de teste (DEMO), apagadas no
 * fim (a auditoria fica: é só de acrescento).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import { createAuthService, type AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Conteúdo das organizações (integração)', () => {
  let db: Database;
  let app: App;
  const run = Date.now().toString(36);
  const memberId = randomUUID();
  const supporterId = randomUUID();
  const orgs: { id: string; slug: string }[] = [];
  const principals = new Map<string, Principal>();
  const created = { proposals: [] as string[], posts: [] as string[], documents: [] as string[] };

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(
    who: string | null,
    method: 'GET' | 'POST' | 'PATCH',
    url: string,
    payload?: object,
  ) {
    const res = await app.inject({
      method,
      url: `/api/v1${url}`,
      ...(who && { headers: { authorization: `Bearer ${who}` } }),
      ...(payload && { payload }),
    });
    return { status: res.statusCode, body: res.json(), cache: res.headers['cache-control'] };
  }

  /** O painel de uma organização (a do teste, por defeito). */
  const panel = (resource: string, org = orgs[0]) =>
    `/console/organizations/${org?.slug ?? ''}/cms/${resource}`;
  const ids = (body: { data: { id: string }[] }) => body.data.map((row) => row.id);

  /** Uma notícia da organização do teste, publicada pela direção. */
  async function publishedPost(title: string) {
    const res = await call('direcao', 'POST', panel('posts'), { title, category: 'economia' });
    expect(res.status).toBe(201);
    created.posts.push(res.body.id);
    await call('direcao', 'PATCH', `${panel('posts')}/${res.body.id}`, {
      version: 1,
      excerpt: '[DEMO] Excerto.',
      body: '[DEMO] Corpo da notícia.',
    });
    await call('direcao', 'POST', `${panel('posts')}/${res.body.id}/transition`, {
      to: 'in_review',
      version: 2,
    });
    const published = await call('direcao', 'POST', `${panel('posts')}/${res.body.id}/transition`, {
      to: 'published',
      version: 2,
    });
    expect(published.status).toBe(200);
    return published.body as { id: string; slug: string };
  }

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [memberId, '[DEMO] Filiado (teste de conteúdo)'],
      [supporterId, '[DEMO] Simpatizante (teste de conteúdo)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    // Duas organizações DEMO: a do teste (com um filiado e um simpatizante) e outra.
    for (const name of ['conteudo', 'outra']) {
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
    const team = (role: 'ORG_ADMIN' | 'EDITOR', org = orgs[0], aal: 'aal1' | 'aal2' = 'aal2') => ({
      ...s,
      userId: editorId,
      aal,
      roles: [{ role, scopeOrganizationId: org?.id ?? null }],
    });
    principals.set('direcao', team('ORG_ADMIN'));
    principals.set('direcao-sem-mfa', team('ORG_ADMIN', orgs[0], 'aal1'));
    principals.set('editor-org', team('EDITOR'));
    principals.set('direcao-outra', team('ORG_ADMIN', orgs[1]));
    // O editor da plataforma: não é da organização.
    principals.set('editor', { ...s, userId: editorId, aal: 'aal2', roles: [{ role: 'EDITOR' }] });
    // O filiado, com o papel de membro na organização (como o dá a autenticação).
    principals.set('filiado', {
      ...s,
      userId: memberId,
      aal: 'aal1',
      roles: [{ role: 'USER' }, { role: 'MEMBER', scopeOrganizationId: orgs[0]?.id ?? null }],
    });
    // O simpatizante aprovado (vê os internos para os filiados e os simpatizantes, 3B.8d).
    principals.set('simpatizante', {
      ...s,
      userId: supporterId,
      aal: 'aal1',
      roles: [{ role: 'USER' }],
    });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.proposal.deleteMany({ where: { id: { in: created.proposals } } });
    await db.post.deleteMany({ where: { id: { in: created.posts } } });
    await db.document.deleteMany({ where: { id: { in: created.documents } } });
    await db.organization.deleteMany({ where: { id: { in: orgs.map((o) => o.id) } } });
    await db.session.deleteMany({ where: { userId: { in: [memberId, supporterId] } } });
    await db.user.deleteMany({ where: { id: { in: [memberId, supporterId] } } });
    await app.close();
    await db.$disconnect();
  });

  it('cada filiação aprovada dá o papel de membro na organização (só as verificadas)', async () => {
    const auth = createAuthService({
      db,
      verifyToken: async (token) => ({
        userId: token,
        sessionId: randomUUID(),
        aal: 'aal1',
        suggestedName: null,
      }),
      sessions: {
        isActive: async () => true,
        list: async () => [],
        revoke: async () => [],
      },
    });
    const meta = { userAgent: undefined, deviceId: undefined };
    const orgRoles = async (userId: string) =>
      (await auth.authenticate(`Bearer ${userId}`, meta)).roles.filter(
        (g) => g.scopeOrganizationId,
      );

    expect(await orgRoles(memberId)).toEqual([
      { role: 'MEMBER', scopeOrganizationId: orgs[0]?.id },
    ]);
    // Simpatizar não é filiar-se.
    expect(await orgRoles(supporterId)).toEqual([]);
    await db.organization.update({
      where: { id: orgs[0]?.id ?? '' },
      data: { status: 'suspended' },
    });
    try {
      expect(await orgRoles(memberId)).toEqual([]);
    } finally {
      await db.organization.update({
        where: { id: orgs[0]?.id ?? '' },
        data: { status: 'verified' },
      });
    }
  });

  it('a direção publica uma notícia da organização; as listas públicas filtram por organização', async () => {
    const post = await publishedPost(`[DEMO] Notícia da organização ${run}`);
    const row = await db.post.findUniqueOrThrow({
      where: { id: post.id },
      select: { organizationId: true },
    });
    expect(row.organizationId).toBe(orgs[0]?.id);
    expect((await call(null, 'GET', `/posts/${post.slug}`)).status).toBe(200);

    const ofOrg = await call(null, 'GET', `/posts?organization=${orgs[0]?.slug}&limit=50`);
    expect(ids(ofOrg.body)).toEqual([post.id]);
    // Cada conteúdo diz de que organização é (a página dele é na dela).
    expect(ofOrg.body.data[0].organization).toEqual({
      slug: orgs[0]?.slug,
      name: `[DEMO] Associação conteudo ${run}`,
    });
    const ofOther = await call(null, 'GET', `/posts?organization=${orgs[1]?.slug}&limit=50`);
    expect(ofOther.body.data).toEqual([]);
    const ofMovement = await call(null, 'GET', '/posts?organization=libertario&limit=50');
    expect(ids(ofMovement.body)).not.toContain(post.id);

    // A equipa da plataforma não tem CMS (3B.8c-3b): o conteúdo é só do painel da organização.
    expect((await call('editor', 'GET', `/cms/posts/${post.id}`)).status).toBe(404);
  });

  it('quem não é da organização: 404; a direção sem segundo fator: MFA obrigatório', async () => {
    expect((await call(null, 'GET', panel('posts'))).status).toBe(401);
    expect((await call('editor', 'GET', panel('posts'))).status).toBe(404);
    expect((await call('direcao-outra', 'GET', panel('posts'))).status).toBe(404);
    expect(
      (await call('direcao', 'GET', panel('posts', { id: '', slug: 'nao-existe' }))).status,
    ).toBe(404);
    const mfa = await call('direcao-sem-mfa', 'GET', panel('posts'));
    expect(mfa.status).toBe(403);
    expect(mfa.body.error.code).toBe('MFA_REQUIRED');

    // Cada painel só tem os conteúdos da sua organização.
    const post = await publishedPost(`[DEMO] Notícia só desta organização ${run}`);
    expect(
      (await call('direcao-outra', 'GET', `${panel('posts', orgs[1])}/${post.id}`)).status,
    ).toBe(404);
    expect(ids((await call('direcao-outra', 'GET', panel('posts', orgs[1]))).body)).toEqual([]);
  });

  it('o filiado escreve uma proposta e envia-a para revisão; a direção publica', async () => {
    const draft = await call('filiado', 'POST', panel('proposals'), {
      title: `[DEMO] Proposta de um filiado ${run}`,
      sector: 'ambiente',
    });
    expect(draft.status).toBe(201);
    const { id, slug } = draft.body;
    created.proposals.push(id);
    expect(draft.body).toMatchObject({ status: 'draft', version: 1 });

    // Só vê as suas; notícias e documentos são da direção e dos editores.
    expect(ids((await call('filiado', 'GET', panel('proposals'))).body)).toEqual([id]);
    expect((await call('filiado', 'GET', panel('posts'))).status).toBe(403);
    expect(
      (
        await call('filiado', 'POST', panel('documents'), {
          title: '[DEMO] Documento recusado',
          category: 'report',
        })
      ).status,
    ).toBe(403);
    // A outra organização não a vê.
    expect(
      (await call('direcao-outra', 'GET', `${panel('proposals', orgs[1])}/${id}`)).status,
    ).toBe(404);

    const edited = await call('filiado', 'PATCH', `${panel('proposals')}/${id}`, {
      version: 1,
      summary: '[DEMO] Resumo.',
    });
    expect(edited.body.version).toBe(2);
    const review = await call('filiado', 'POST', `${panel('proposals')}/${id}/transition`, {
      to: 'in_review',
      version: 2,
    });
    expect(review.body.status).toBe('in_review');
    expect(
      (
        await call('filiado', 'POST', `${panel('proposals')}/${id}/transition`, {
          to: 'public',
          version: 2,
        })
      ).status,
    ).toBe(403);

    // A direção vê-a na lista, completa-a e publica.
    expect(ids((await call('direcao', 'GET', panel('proposals'))).body)).toContain(id);
    await call('direcao', 'PATCH', `${panel('proposals')}/${id}`, {
      version: 2,
      ...Object.fromEntries(
        ['problem', 'diagnosis', 'objective', 'solution', 'beneficiaries'].map((k) => [
          k,
          `[DEMO] ${k}`,
        ]),
      ),
    });
    const published = await call('direcao', 'POST', `${panel('proposals')}/${id}/transition`, {
      to: 'public',
      version: 3,
    });
    expect(published.status).toBe(200);
    expect((await call(null, 'GET', `/proposals/${slug}`)).status).toBe(200);
    const list = await call(null, 'GET', `/proposals?organization=${orgs[0]?.slug}&limit=50`);
    expect(ids(list.body)).toEqual([id]);
  });

  it('os editores da organização criam documentos nela', async () => {
    const res = await call('editor-org', 'POST', panel('documents'), {
      title: `[DEMO] Documento da organização ${run}`,
      category: 'report',
    });
    expect(res.status).toBe(201);
    created.documents.push(res.body.id);
    const row = await db.document.findUniqueOrThrow({
      where: { id: res.body.id },
      select: { organizationId: true },
    });
    expect(row.organizationId).toBe(orgs[0]?.id);
    expect(ids((await call('editor-org', 'GET', panel('documents'))).body)).toEqual([res.body.id]);
  });

  it('internas: só os filiados (ou também os simpatizantes) as veem (3B.8d)', async () => {
    const draft = await call('direcao', 'POST', panel('posts'), {
      title: `[DEMO] Notícia interna ${run}`,
      category: 'economia',
      excerpt: '[DEMO] Excerto.',
      body: '[DEMO] Corpo.',
      audience: 'members',
    });
    expect(draft.status).toBe(201);
    expect(draft.body).toMatchObject({ visibility: 'internal', audience: 'members' });
    const { id, slug } = draft.body;
    created.posts.push(id);
    await call('direcao', 'POST', `${panel('posts')}/${id}/transition`, {
      to: 'in_review',
      version: 1,
    });
    const published = await call('direcao', 'POST', `${panel('posts')}/${id}/transition`, {
      to: 'published',
      version: 1,
    });
    expect(published.status).toBe(200);

    const list = `/posts?organization=${orgs[0]?.slug}&limit=50`;
    // Sem sessão: não existe (e a lista pública fica em cache).
    const anonymous = await call(null, 'GET', list);
    expect(ids(anonymous.body)).not.toContain(id);
    expect(anonymous.cache).toContain('public');
    expect((await call(null, 'GET', `/posts/${slug}`)).status).toBe(404);
    // O filiado vê-a (nunca em cache partilhada); o simpatizante não.
    const member = await call('filiado', 'GET', list);
    expect(ids(member.body)).toContain(id);
    expect(member.cache).toBe('private, no-store');
    expect((await call('filiado', 'GET', `/posts/${slug}`)).body).toMatchObject({
      visibility: 'internal',
      audience: 'members',
    });
    expect((await call('simpatizante', 'GET', `/posts/${slug}`)).status).toBe(404);
    // Também para os simpatizantes: passa a vê-la.
    const widened = await call('direcao', 'PATCH', `${panel('posts')}/${id}`, {
      version: 1,
      audience: 'supporters',
    });
    expect(widened.body).toMatchObject({ visibility: 'internal', audience: 'supporters' });
    expect((await call('simpatizante', 'GET', `/posts/${slug}`)).status).toBe(200);
    // Outra organização: ninguém de fora a vê.
    expect(ids((await call('direcao-outra', 'GET', list)).body)).not.toContain(id);
    // A BD não deixa uma pública só para alguns.
    await expect(
      db.post.update({ where: { id }, data: { visibility: 'public' } }),
    ).rejects.toThrow();
  });

  it('organização suspensa: o painel fica só de leitura e o conteúdo sai das listas públicas', async () => {
    const post = await publishedPost(`[DEMO] Notícia antes da suspensão ${run}`);
    await db.organization.update({
      where: { id: orgs[0]?.id ?? '' },
      data: { status: 'suspended' },
    });
    try {
      expect((await call('direcao', 'GET', panel('posts'))).status).toBe(200);
      const blocked = await call('direcao', 'POST', panel('posts'), {
        title: '[DEMO] Notícia recusada',
        category: 'economia',
      });
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.details).toEqual([{ path: 'organization', issue: 'suspended' }]);
      expect((await call(null, 'GET', `/posts/${post.slug}`)).status).toBe(404);
      const list = await call(null, 'GET', `/posts?organization=${orgs[0]?.slug}&limit=50`);
      expect(list.body.data).toEqual([]);
    } finally {
      await db.organization.update({
        where: { id: orgs[0]?.id ?? '' },
        data: { status: 'verified' },
      });
    }
  });
});
