/**
 * CMS contra a BD real (Supabase de desenvolvimento), com utilizadores DEMO do seed, no
 * painel do Movimento Libertário (a organização n.º 1, dona do conteúdo do seed): desde a
 * 3B.8c-3b, o conteúdo só se gere no painel de cada organização, com os papéis dela.
 * A autenticação é simulada (o token diz quem é e com que nível de MFA): assim
 * testa-se o RBAC, as transições e as versões sem depender de códigos TOTP.
 * Tudo o que os testes criam é apagado no fim (a auditoria, append-only, fica).
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { FIRST_ORGANIZATION_ID } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { slugify } from './cms/slug.ts';
import { ApiHttpError } from './lib/errors.ts';
import { createMemoryFileStore } from './storage/file-store.ts';
import { buildTestApp, testConfig } from './test-helpers.ts';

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
  const files = createMemoryFileStore();
  const principals = new Map<string, Principal>();
  const created = { proposals: [] as string[], posts: [] as string[], documents: [] as string[] };
  const tag = `teste-cms-${Date.now()}`;
  /** O painel do Movimento Libertário. */
  const CMS = '/console/organizations/libertario/cms';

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
    principals.set('editor', {
      ...base,
      userId: editor,
      aal: 'aal2',
      roles: [{ role: 'EDITOR', scopeOrganizationId: FIRST_ORGANIZATION_ID }],
    });
    principals.set('editor-sem-mfa', {
      ...base,
      userId: editor,
      aal: 'aal1',
      roles: [{ role: 'EDITOR', scopeOrganizationId: FIRST_ORGANIZATION_ID }],
    });
    principals.set('membro', {
      ...base,
      userId: member,
      aal: 'aal1',
      roles: [{ role: 'MEMBER', scopeOrganizationId: FIRST_ORGANIZATION_ID }],
    });
    principals.set('outro-membro', {
      ...base,
      userId: other,
      aal: 'aal1',
      roles: [{ role: 'MEMBER', scopeOrganizationId: FIRST_ORGANIZATION_ID }],
    });
    principals.set('utilizador', { ...base, userId: user, aal: 'aal1', roles: [{ role: 'USER' }] });
    // A coordenação pede o segundo fator (3B.8c-4).
    principals.set('coordenador-praia', {
      ...base,
      userId: other,
      aal: 'aal2',
      roles: [
        {
          role: 'LOCAL_COORDINATOR',
          scopeMunicipalityId: praia.id,
          scopeOrganizationId: FIRST_ORGANIZATION_ID,
        },
      ],
    });
    app = await buildTestApp({
      db,
      auth: fakeAuth,
      fileStore: files,
      config: testConfig({ documentMaxBytes: 4096 }),
    });
  });

  afterAll(async () => {
    await db.proposal.deleteMany({ where: { id: { in: created.proposals } } });
    await db.post.deleteMany({ where: { id: { in: created.posts } } });
    await db.document.deleteMany({ where: { id: { in: created.documents } } });
    await app.close();
    await db.$disconnect();
  });

  describe('acesso', () => {
    it('sem sessão: 401; sem papel na organização: 404; editor sem MFA: MFA_REQUIRED', async () => {
      expect((await call(null, 'GET', `${CMS}/proposals`)).status).toBe(401);
      expect((await call('utilizador', 'GET', `${CMS}/proposals`)).status).toBe(404);
      // O CMS do painel da plataforma já não existe (3B.8c-3b).
      expect((await call('editor', 'GET', '/cms/proposals')).status).toBe(404);
      const res = await call('editor-sem-mfa', 'POST', `${CMS}/posts`, {
        title: `${tag} x`,
        category: 'economia',
      });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('MFA_REQUIRED');
    });
  });

  describe('propostas: rascunho → revisão → publicação', () => {
    let id: string;
    let slug: string;

    it('o membro cria um rascunho: slug gerado, DEMO, versão 1 guardada e auditada', async () => {
      const res = await call('membro', 'POST', `${CMS}/proposals`, {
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
      expect((await call('outro-membro', 'GET', `${CMS}/proposals/${id}`)).status).toBe(404);
      const list = await call('outro-membro', 'GET', `${CMS}/proposals`);
      expect(list.body.data.map((p: { id: string }) => p.id)).not.toContain(id);
    });

    it('o rascunho nunca aparece na API pública', async () => {
      expect((await call(null, 'GET', `/proposals/${slug}`)).status).toBe(404);
    });

    it('edição com versão antiga: CONFLICT; com a certa: versão 2', async () => {
      const stale = await call('membro', 'PATCH', `${CMS}/proposals/${id}`, {
        version: 7,
        summary: 'x',
      });
      expect(stale.status).toBe(409);
      const ok = await call('membro', 'PATCH', `${CMS}/proposals/${id}`, {
        version: 1,
        summary: '[DEMO] Resumo de teste.',
        changeNote: 'Resumo',
      });
      expect(ok.status).toBe(200);
      expect(ok.body.version).toBe(2);
      expect(await db.proposalVersion.count({ where: { proposalId: id } })).toBe(2);
    });

    it('o membro envia para revisão e deixa de poder editar ou publicar', async () => {
      const review = await call('membro', 'POST', `${CMS}/proposals/${id}/transition`, {
        to: 'in_review',
        version: 2,
      });
      expect(review.body.status).toBe('in_review');
      expect(
        (await call('membro', 'PATCH', `${CMS}/proposals/${id}`, { version: 2, summary: 'y' }))
          .status,
      ).toBe(403);
      expect(
        (
          await call('membro', 'POST', `${CMS}/proposals/${id}/transition`, {
            to: 'public',
            version: 2,
          })
        ).status,
      ).toBe(403);
    });

    it('publicar exige os campos editoriais (lista o que falta)', async () => {
      const res = await call('editor', 'POST', `${CMS}/proposals/${id}/transition`, {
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
      await call('editor', 'PATCH', `${CMS}/proposals/${id}`, {
        version: 2,
        ...texts,
        indicators: [{ name: '[DEMO] Indicador', target: 10, unit: '%' }],
      });
      const res = await call('editor', 'POST', `${CMS}/proposals/${id}/transition`, {
        to: 'public',
        version: 3,
      });
      expect(res.body.error.details).toEqual([
        { path: 'sources', issue: 'required_for_publication' },
      ]);
    });

    it('o editor publica: aparece na API pública; o slug fica bloqueado', async () => {
      await call('editor', 'PATCH', `${CMS}/proposals/${id}`, {
        version: 3,
        sources: [{ title: '[DEMO] Fonte', url: 'https://example.org' }],
      });
      const res = await call('editor', 'POST', `${CMS}/proposals/${id}/transition`, {
        to: 'public',
        version: 4,
      });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('public');
      expect(res.body.publishedAt).not.toBeNull();
      expect((await call(null, 'GET', `/proposals/${slug}`)).status).toBe(200);

      const slugChange = await call('editor', 'PATCH', `${CMS}/proposals/${id}`, {
        version: 4,
        slug: `${tag}-novo`,
      });
      expect(slugChange.status).toBe(409);
    });

    it('transição fora do fluxo: 400', async () => {
      const res = await call('editor', 'POST', `${CMS}/proposals/${id}/transition`, {
        to: 'draft',
        version: 4,
      });
      expect(res.status).toBe(400);
    });

    it('fontes só aceitam ligações web', async () => {
      const res = await call('editor', 'PATCH', `${CMS}/proposals/${id}`, {
        version: 4,
        sources: [{ title: 'x y', url: 'javascript:alert(1)' }],
      });
      expect(res.status).toBe(400);
    });
  });

  describe('território', () => {
    it('coordenador da Praia só cria propostas na Praia (com o segundo fator)', async () => {
      principals.set('coordenador-sem-mfa', {
        ...(principals.get('coordenador-praia') as Principal),
        aal: 'aal1',
      });
      const mfa = await call('coordenador-sem-mfa', 'POST', `${CMS}/proposals`, {
        title: `${tag} sem mfa`,
        sector: 'turismo',
        municipality: 'praia',
      });
      expect(mfa.body.error.code).toBe('MFA_REQUIRED');
      const fora = await call('coordenador-praia', 'POST', `${CMS}/proposals`, {
        title: `${tag} fora`,
        sector: 'turismo',
        municipality: 'sal',
      });
      expect(fora.status).toBe(403);
      const dentro = await call('coordenador-praia', 'POST', `${CMS}/proposals`, {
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
      const res = await call('editor', 'POST', `${CMS}/posts`, {
        title: `Notícia ${tag}`,
        category: 'economia',
      });
      expect(res.status).toBe(201);
      const { id, slug } = res.body;
      created.posts.push(id);

      const incomplete = await call('editor', 'POST', `${CMS}/posts/${id}/transition`, {
        to: 'published',
        version: 1,
      });
      expect(incomplete.status).toBe(400);

      await call('editor', 'PATCH', `${CMS}/posts/${id}`, {
        version: 1,
        excerpt: '[DEMO] Excerto.',
        body: '[DEMO] Corpo **em Markdown**.',
      });
      await call('editor', 'POST', `${CMS}/posts/${id}/transition`, {
        to: 'in_review',
        version: 2,
      });
      const published = await call('editor', 'POST', `${CMS}/posts/${id}/transition`, {
        to: 'published',
        version: 2,
      });
      expect(published.body.status).toBe('published');
      expect((await call(null, 'GET', `/posts/${slug}`)).status).toBe(200);

      await call('editor', 'POST', `${CMS}/posts/${id}/transition`, { to: 'archived', version: 2 });
      expect((await call(null, 'GET', `/posts/${slug}`)).status).toBe(404);
    });
  });

  describe('documentos', () => {
    it('criar com a versão 1 e acrescentar a versão 2', async () => {
      const res = await call('editor', 'POST', `${CMS}/documents`, {
        title: `Documento ${tag}`,
        category: 'report',
        tags: ['Demo', 'teste'],
        changeNote: 'Primeira versão',
      });
      expect(res.status).toBe(201);
      created.documents.push(res.body.id);
      expect(res.body.tags).toEqual(['demo', 'teste']);
      expect(res.body.versions).toHaveLength(1);

      const v2 = await call('editor', 'POST', `${CMS}/documents/${res.body.id}/versions`, {
        version: 1,
        changeNote: 'Revisão de números',
      });
      expect(v2.status).toBe(201);
      expect(v2.body.currentVersion).toBe(2);
      expect(v2.body.versions.map((v: { version: number }) => v.version)).toEqual([2, 1]);
    });
  });

  describe('ficheiros dos documentos', () => {
    /** Pedido multipart com um único ficheiro (como o painel envia). */
    async function upload(who: string, url: string, content: Buffer, name = 'doc.pdf') {
      const boundary = `----republica${Date.now()}`;
      const body = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: application/pdf\r\n\r\n`,
        ),
        content,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      const res = await app.inject({
        method: 'POST',
        url: `/api/v1${url}`,
        headers: {
          authorization: `Bearer ${who}`,
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload: body,
      });
      return { status: res.statusCode, body: res.json() };
    }

    const PDF = Buffer.from('%PDF-1.7\n[DEMO] ficheiro de teste\n%%EOF\n');
    let id: string;
    let slug: string;

    beforeAll(async () => {
      const res = await call('editor', 'POST', `${CMS}/documents`, {
        title: `Ficheiro ${tag}`,
        category: 'report',
        description: '[DEMO] Documento com ficheiro.',
      });
      ({ id, slug } = res.body);
      created.documents.push(id);
    });

    it('recusa o que não é PDF (pelo conteúdo, não pelo nome)', async () => {
      const res = await upload(
        'editor',
        `${CMS}/documents/${id}/versions/1/file`,
        Buffer.from('<html>'),
      );
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ path: 'file', issue: 'not_pdf' }]);
    });

    it('recusa ficheiros acima do limite', async () => {
      const big = Buffer.concat([PDF, Buffer.alloc(5000, 32)]);
      const res = await upload('editor', `${CMS}/documents/${id}/versions/1/file`, big);
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ path: 'file', issue: 'too_large' }]);
    });

    it('sem permissão: 403 (o ficheiro nem chega a ser lido)', async () => {
      const res = await upload('membro', `${CMS}/documents/${id}/versions/1/file`, PDF);
      expect(res.status).toBe(403);
    });

    it('carrega o PDF: tamanho, impressão digital e auditoria', async () => {
      const res = await upload('editor', `${CMS}/documents/${id}/versions/1/file`, PDF);
      expect(res.status).toBe(200);
      expect(res.body.versions[0]).toMatchObject({
        version: 1,
        hasFile: true,
        mimeType: 'application/pdf',
        sizeBytes: PDF.length,
      });
      const v = await db.documentVersion.findFirstOrThrow({
        where: { documentId: id, version: 1 },
      });
      expect(v.checksum).toMatch(/^[0-9a-f]{64}$/);
      expect(files.files.has(v.fileKey ?? '')).toBe(true);
      expect(
        await db.auditLog.count({ where: { entityId: id, action: 'document.file_upload' } }),
      ).toBe(1);
      // A chave interna do storage nunca sai da API.
      expect(JSON.stringify(res.body)).not.toContain('documents/');
    });

    it('o painel obtém uma ligação temporária', async () => {
      const res = await call('editor', 'GET', `${CMS}/documents/${id}/versions/1/file`);
      expect(res.status).toBe(200);
      expect(res.body.expiresInSeconds).toBe(300);
      expect(res.body.url).toContain(`filename=${slug}-v1.pdf`);
    });

    it('público: 404 antes de publicar; depois, redireciona para a ligação temporária', async () => {
      const before = await app.inject(`/api/v1/documents/${slug}/versions/1/file`);
      expect(before.statusCode).toBe(404);

      await call('editor', 'POST', `${CMS}/documents/${id}/transition`, {
        to: 'in_review',
        version: 1,
      });
      const pub = await call('editor', 'POST', `${CMS}/documents/${id}/transition`, {
        to: 'published',
        version: 1,
      });
      expect(pub.body.status).toBe('published');

      const after = await app.inject(`/api/v1/documents/${slug}/versions/1/file`);
      expect(after.statusCode).toBe(302);
      expect(after.headers.location).toMatch(/^https:\/\/ficheiros\.test\//);
      expect(after.headers['cache-control']).toBe('no-store');
    });

    it('publicado: o ficheiro da versão não muda (cria-se uma versão nova)', async () => {
      const res = await upload('editor', `${CMS}/documents/${id}/versions/1/file`, PDF);
      expect(res.status).toBe(409);
      expect(res.body.error.details).toEqual([{ path: 'file', issue: 'locked' }]);
    });

    it('sem storage configurado: 503', async () => {
      const noStorage = await buildTestApp({ db, auth: fakeAuth, fileStore: null });
      const res = await noStorage.inject(`/api/v1/documents/${slug}/versions/1/file`);
      expect(res.statusCode).toBe(503);
      await noStorage.close();
    });
  });

  describe('envio direto do PDF (navegador → storage)', () => {
    const PDF = Buffer.from('%PDF-1.7\n[DEMO] envio direto\n%%EOF\n');
    let id: string;
    let otherId: string;

    /** O que o navegador faz: PUT para a ligação assinada (aqui, o storage em memória). */
    const browserPut = (url: string, bytes: Buffer) =>
      files.put(
        decodeURIComponent(new URL(url).pathname.replace('/upload/', '')),
        bytes,
        'application/pdf',
      );
    const ticket = (who: string, docId: string, sizeBytes: number) =>
      call(who, 'POST', `${CMS}/documents/${docId}/versions/1/upload`, { sizeBytes });
    const complete = (who: string, docId: string, uploadId: string) =>
      call(who, 'POST', `${CMS}/documents/${docId}/versions/1/upload/complete`, { uploadId });
    const fileKeyOf = async (docId: string) =>
      (await db.documentVersion.findFirstOrThrow({ where: { documentId: docId, version: 1 } }))
        .fileKey;

    beforeAll(async () => {
      const make = async (title: string) => {
        const res = await call('editor', 'POST', `${CMS}/documents`, {
          title: `${title} ${tag}`,
          category: 'report',
        });
        created.documents.push(res.body.id);
        return res.body.id as string;
      };
      id = await make('Envio direto');
      otherId = await make('Outro documento');
    });

    it('autorização: sem permissão 403; acima do limite recusada antes do envio', async () => {
      expect((await ticket('membro', id, PDF.length)).status).toBe(403);
      const big = await ticket('editor', id, 5000);
      expect(big.status).toBe(400);
      expect(big.body.error.details).toEqual([{ path: 'file', issue: 'too_large' }]);
    });

    it('fluxo completo: autorizar → enviar → confirmar (tamanho, impressão digital, auditoria)', async () => {
      const t = await ticket('editor', id, PDF.length);
      expect(t.status).toBe(200);
      expect(t.body).toMatchObject({ contentType: 'application/pdf', expiresInSeconds: 300 });
      // A chave interna do storage nunca sai da API (só o uploadId opaco).
      expect(JSON.stringify({ ...t.body, url: undefined })).not.toContain('documents/');

      await browserPut(t.body.url, PDF);
      const res = await complete('editor', id, t.body.uploadId);
      expect(res.status).toBe(200);
      expect(res.body.versions[0]).toMatchObject({
        version: 1,
        hasFile: true,
        mimeType: 'application/pdf',
        sizeBytes: PDF.length,
      });
      const v = await db.documentVersion.findFirstOrThrow({
        where: { documentId: id, version: 1 },
      });
      expect(v.checksum).toBe(createHash('sha256').update(PDF).digest('hex'));
      expect(
        await db.auditLog.count({ where: { entityId: id, action: 'document.file_upload' } }),
      ).toBe(1);

      // Confirmar outra vez (duplo clique): sem efeito nem auditoria repetida.
      expect((await complete('editor', id, t.body.uploadId)).status).toBe(200);
      expect(
        await db.auditLog.count({ where: { entityId: id, action: 'document.file_upload' } }),
      ).toBe(1);
    });

    it('substituir: o ficheiro anterior é apagado do storage', async () => {
      const before = await fileKeyOf(id);
      const t = await ticket('editor', id, PDF.length);
      await browserPut(t.body.url, PDF);
      expect((await complete('editor', id, t.body.uploadId)).status).toBe(200);
      const after = await fileKeyOf(id);
      expect(after).not.toBe(before);
      expect(files.files.has(before ?? '')).toBe(false);
      expect(files.files.has(after ?? '')).toBe(true);
    });

    it('confirmar sem ter enviado: upload_missing', async () => {
      const t = await ticket('editor', otherId, PDF.length);
      const res = await complete('editor', otherId, t.body.uploadId);
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ path: 'file', issue: 'upload_missing' }]);
    });

    it('o uploadId só vale para o documento autorizado', async () => {
      const t = await ticket('editor', id, PDF.length);
      await browserPut(t.body.url, PDF);
      const res = await complete('editor', otherId, t.body.uploadId);
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ path: 'file', issue: 'upload_missing' }]);
    });

    it('conteúdo que não é PDF ou maior do que o limite: recusado e apagado', async () => {
      for (const [bytes, issue] of [
        [Buffer.from('<html>não</html>'), 'not_pdf'],
        [Buffer.concat([PDF, Buffer.alloc(5000, 32)]), 'too_large'],
      ] as const) {
        const t = await ticket('editor', otherId, PDF.length);
        await browserPut(t.body.url, bytes);
        const key = decodeURIComponent(new URL(t.body.url).pathname.replace('/upload/', ''));
        const res = await complete('editor', otherId, t.body.uploadId);
        expect(res.status).toBe(400);
        expect(res.body.error.details).toEqual([{ path: 'file', issue }]);
        expect(files.files.has(key)).toBe(false);
      }
      expect(await fileKeyOf(otherId)).toBeNull();
    });
  });
});
