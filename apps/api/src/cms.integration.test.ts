/**
 * CMS contra a BD real (Supabase de desenvolvimento), com utilizadores DEMO do seed.
 * A autenticação é simulada (o token diz quem é e com que nível de MFA): assim
 * testa-se o RBAC, as transições e as versões sem depender de códigos TOTP.
 * Tudo o que os testes criam é apagado no fim (a auditoria, append-only, fica).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { slugify } from './cms/slug.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe('slugify', () => {
  it('tira acentos e pontuação', () => {
    expect(slugify('Água potável para São Vicente!')).toBe('agua-potavel-para-sao-vicente');
    expect(slugify('   ')).toBe('conteudo');
  });
});

describe.skipIf(!databaseUrl)('CMS (integração)', () => {
  let db: Database;
  let app: App;
  const principals = new Map<string, Principal>();
  const created = { proposals: [] as string[], posts: [] as string[], documents: [] as string[] };
  const tag = `teste-cms-${Date.now()}`;

  /** Token = nome do principal. Sem token → 401, como na API real. */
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
    return { status: res.statusCode, body: res.json() };
  }

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    const userOf = async (role: 'EDITOR' | 'MEMBER' | 'USER' | 'MODERATOR') =>
      (
        await db.userRole.findFirstOrThrow({
          where: { roleKey: role, revokedAt: null, user: { isDemo: true } },
        })
      ).userId;
    const [editor, member, user, other] = await Promise.all([
      userOf('EDITOR'),
      userOf('MEMBER'),
      userOf('USER'),
      userOf('MODERATOR'),
    ]);
    const praia = await db.municipality.findUniqueOrThrow({ where: { slug: 'praia' } });
    const base = { sessionId: '00000000-0000-4000-8000-000000000000' };
    principals.set('editor', { ...base, userId: editor, aal: 'aal2', roles: [{ role: 'EDITOR' }] });
    principals.set('editor-sem-mfa', {
      ...base,
      userId: editor,
      aal: 'aal1',
      roles: [{ role: 'EDITOR' }],
    });
    principals.set('membro', { ...base, userId: member, aal: 'aal1', roles: [{ role: 'MEMBER' }] });
    principals.set('outro-membro', {
      ...base,
      userId: other,
      aal: 'aal1',
      roles: [{ role: 'MEMBER' }],
    });
    principals.set('utilizador', { ...base, userId: user, aal: 'aal1', roles: [{ role: 'USER' }] });
    principals.set('coordenador-praia', {
      ...base,
      userId: other,
      aal: 'aal1',
      roles: [{ role: 'LOCAL_COORDINATOR', scopeMunicipalityId: praia.id }],
    });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.proposal.deleteMany({ where: { id: { in: created.proposals } } });
    await db.post.deleteMany({ where: { id: { in: created.posts } } });
    await db.document.deleteMany({ where: { id: { in: created.documents } } });
    await app.close();
    await db.$disconnect();
  });

  describe('acesso', () => {
    it('sem sessão: 401; sem permissão: 403; editor sem MFA: MFA_REQUIRED', async () => {
      expect((await call(null, 'GET', '/cms/proposals')).status).toBe(401);
      expect((await call('utilizador', 'GET', '/cms/proposals')).status).toBe(403);
      const res = await call('editor-sem-mfa', 'POST', '/cms/posts', { title: `${tag} x` });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('MFA_REQUIRED');
    });
  });

  describe('propostas: rascunho → revisão → publicação', () => {
    let id: string;
    let slug: string;

    it('o membro cria um rascunho: slug gerado, DEMO, versão 1 guardada e auditada', async () => {
      const res = await call('membro', 'POST', '/cms/proposals', {
        title: `Água para ${tag}`,
        sector: 'ambiente',
      });
      expect(res.status).toBe(201);
      ({ id, slug } = res.body);
      created.proposals.push(id);
      expect(slug).toBe(`agua-para-${tag}`);
      expect(res.body).toMatchObject({ status: 'draft', version: 1, isDemo: true });
      expect(await db.proposalVersion.count({ where: { proposalId: id } })).toBe(1);
      expect(await db.auditLog.count({ where: { entityId: id, action: 'proposal.create' } })).toBe(
        1,
      );
    });

    it('outro membro não a vê (404) nem a edita', async () => {
      expect((await call('outro-membro', 'GET', `/cms/proposals/${id}`)).status).toBe(404);
      const list = await call('outro-membro', 'GET', '/cms/proposals');
      expect(list.body.data.map((p: { id: string }) => p.id)).not.toContain(id);
    });

    it('o rascunho nunca aparece na API pública', async () => {
      expect((await call(null, 'GET', `/proposals/${slug}`)).status).toBe(404);
    });

    it('edição com versão antiga: CONFLICT; com a certa: versão 2', async () => {
      const stale = await call('membro', 'PATCH', `/cms/proposals/${id}`, {
        version: 7,
        summary: 'x',
      });
      expect(stale.status).toBe(409);
      const ok = await call('membro', 'PATCH', `/cms/proposals/${id}`, {
        version: 1,
        summary: '[DEMO] Resumo de teste.',
        changeNote: 'Resumo',
      });
      expect(ok.status).toBe(200);
      expect(ok.body.version).toBe(2);
      expect(await db.proposalVersion.count({ where: { proposalId: id } })).toBe(2);
    });

    it('o membro envia para revisão e deixa de poder editar ou publicar', async () => {
      const review = await call('membro', 'POST', `/cms/proposals/${id}/transition`, {
        to: 'in_review',
        version: 2,
      });
      expect(review.body.status).toBe('in_review');
      expect(
        (await call('membro', 'PATCH', `/cms/proposals/${id}`, { version: 2, summary: 'y' }))
          .status,
      ).toBe(403);
      expect(
        (
          await call('membro', 'POST', `/cms/proposals/${id}/transition`, {
            to: 'public',
            version: 2,
          })
        ).status,
      ).toBe(403);
    });

    it('publicar exige os campos editoriais (lista o que falta)', async () => {
      const res = await call('editor', 'POST', `/cms/proposals/${id}/transition`, {
        to: 'public',
        version: 2,
      });
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual([
        'problem',
        'diagnosis',
        'objective',
        'solution',
        'beneficiaries',
      ]);
    });

    it('indicadores sem fonte não são publicados', async () => {
      const texts = Object.fromEntries(
        ['problem', 'diagnosis', 'objective', 'solution', 'beneficiaries'].map((k) => [
          k,
          `[DEMO] ${k}`,
        ]),
      );
      await call('editor', 'PATCH', `/cms/proposals/${id}`, {
        version: 2,
        ...texts,
        indicators: [{ name: '[DEMO] Indicador', target: 10, unit: '%' }],
      });
      const res = await call('editor', 'POST', `/cms/proposals/${id}/transition`, {
        to: 'public',
        version: 3,
      });
      expect(res.body.error.details).toEqual([
        { path: 'sources', issue: 'required_for_publication' },
      ]);
    });

    it('o editor publica: aparece na API pública; o slug fica bloqueado', async () => {
      await call('editor', 'PATCH', `/cms/proposals/${id}`, {
        version: 3,
        sources: [{ title: '[DEMO] Fonte', url: 'https://example.org' }],
      });
      const res = await call('editor', 'POST', `/cms/proposals/${id}/transition`, {
        to: 'public',
        version: 4,
      });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('public');
      expect(res.body.publishedAt).not.toBeNull();
      expect((await call(null, 'GET', `/proposals/${slug}`)).status).toBe(200);

      const slugChange = await call('editor', 'PATCH', `/cms/proposals/${id}`, {
        version: 4,
        slug: `${tag}-novo`,
      });
      expect(slugChange.status).toBe(409);
    });

    it('transição fora do fluxo: 400', async () => {
      const res = await call('editor', 'POST', `/cms/proposals/${id}/transition`, {
        to: 'draft',
        version: 4,
      });
      expect(res.status).toBe(400);
    });

    it('fontes só aceitam ligações web', async () => {
      const res = await call('editor', 'PATCH', `/cms/proposals/${id}`, {
        version: 4,
        sources: [{ title: 'x y', url: 'javascript:alert(1)' }],
      });
      expect(res.status).toBe(400);
    });
  });

  describe('território', () => {
    it('coordenador da Praia só cria propostas na Praia', async () => {
      const fora = await call('coordenador-praia', 'POST', '/cms/proposals', {
        title: `${tag} fora`,
        sector: 'turismo',
        municipality: 'sal',
      });
      expect(fora.status).toBe(403);
      const dentro = await call('coordenador-praia', 'POST', '/cms/proposals', {
        title: `${tag} dentro`,
        sector: 'turismo',
        municipality: 'praia',
      });
      expect(dentro.status).toBe(201);
      created.proposals.push(dentro.body.id);
      expect(dentro.body.municipality.slug).toBe('praia');
    });
  });

  describe('notícias', () => {
    it('criar, publicar (exige excerto e corpo), arquivar', async () => {
      const res = await call('editor', 'POST', '/cms/posts', {
        title: `Notícia ${tag}`,
        category: 'economia',
      });
      expect(res.status).toBe(201);
      const { id, slug } = res.body;
      created.posts.push(id);

      const incomplete = await call('editor', 'POST', `/cms/posts/${id}/transition`, {
        to: 'published',
        version: 1,
      });
      expect(incomplete.status).toBe(400);

      await call('editor', 'PATCH', `/cms/posts/${id}`, {
        version: 1,
        excerpt: '[DEMO] Excerto.',
        body: '[DEMO] Corpo **em Markdown**.',
      });
      await call('editor', 'POST', `/cms/posts/${id}/transition`, { to: 'in_review', version: 2 });
      const published = await call('editor', 'POST', `/cms/posts/${id}/transition`, {
        to: 'published',
        version: 2,
      });
      expect(published.body.status).toBe('published');
      expect((await call(null, 'GET', `/posts/${slug}`)).status).toBe(200);

      await call('editor', 'POST', `/cms/posts/${id}/transition`, { to: 'archived', version: 2 });
      expect((await call(null, 'GET', `/posts/${slug}`)).status).toBe(404);
    });
  });

  describe('documentos', () => {
    it('criar com a versão 1 e acrescentar a versão 2', async () => {
      const res = await call('editor', 'POST', '/cms/documents', {
        title: `Documento ${tag}`,
        category: 'report',
        tags: ['Demo', 'teste'],
        changeNote: 'Primeira versão',
      });
      expect(res.status).toBe(201);
      created.documents.push(res.body.id);
      expect(res.body.tags).toEqual(['demo', 'teste']);
      expect(res.body.versions).toHaveLength(1);

      const v2 = await call('editor', 'POST', `/cms/documents/${res.body.id}/versions`, {
        version: 1,
        changeNote: 'Revisão de números',
      });
      expect(v2.status).toBe(201);
      expect(v2.body.currentVersion).toBe(2);
      expect(v2.body.versions.map((v: { version: number }) => v.version)).toEqual([2, 1]);
    });
  });
});
