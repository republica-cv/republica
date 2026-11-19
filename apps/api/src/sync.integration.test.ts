/**
 * Sincronização (preferências e itens guardados) contra a BD real (Supabase de
 * desenvolvimento), com um utilizador DEMO do seed e autenticação simulada.
 * Tudo o que os testes mudam é reposto no fim.
 */
import { existsSync } from 'node:fs';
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

describe.skipIf(!databaseUrl)('sincronização (integração)', () => {
  let db: Database;
  let app: App;
  let userId: string;
  let proposalId: string;
  let draftPostId: string;
  let originalPreferences: Awaited<ReturnType<typeof loadPreferences>>;
  const loadPreferences = () =>
    db.userPreferences.findUnique({
      where: { userId },
      select: {
        locale: true,
        theme: true,
        reducedMotion: true,
        fontScale: true,
        sync: true,
        fieldUpdatedAt: true,
      },
    });
  const principals = new Map<string, Principal>();

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(
    who: string | null,
    method: 'GET' | 'PATCH' | 'PUT' | 'DELETE',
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

  const changes = (since?: string) =>
    call('utilizador', 'GET', `/sync/changes${since ? `?since=${encodeURIComponent(since)}` : ''}`);

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    userId = (
      await db.userRole.findFirstOrThrow({
        where: { roleKey: 'USER', revokedAt: null, user: { isDemo: true } },
      })
    ).userId;
    proposalId = (
      await db.proposal.findFirstOrThrow({
        where: {
          visibility: 'public',
          deletedAt: null,
          publishedAt: { not: null },
          status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
        },
        select: { id: true },
      })
    ).id;
    draftPostId = (
      await db.post.create({
        data: {
          slug: `rascunho-sync-${Date.now()}`,
          title: '[DEMO] Rascunho (teste de sincronização)',
          excerpt: '[DEMO]',
          body: '[DEMO]',
          category: 'teste',
          authorId: userId,
          isDemo: true,
        },
        select: { id: true },
      })
    ).id;
    originalPreferences = await loadPreferences();
    await db.savedItem.deleteMany({ where: { userId } });

    const base = { sessionId: '00000000-0000-4000-8000-000000000000', aal: 'aal1' as const };
    principals.set('utilizador', { ...base, userId, roles: [{ role: 'USER' }] });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.savedItem.deleteMany({ where: { userId } });
    await db.post.delete({ where: { id: draftPostId } });
    if (originalPreferences) {
      const { sync, fieldUpdatedAt, ...fields } = originalPreferences;
      await db.userPreferences.update({
        where: { userId },
        data: { ...fields, sync: sync ?? {}, fieldUpdatedAt: fieldUpdatedAt ?? {} },
      });
    } else {
      await db.userPreferences.deleteMany({ where: { userId } });
    }
    await app.close();
    await db.$disconnect();
  });

  it('sem sessão: 401', async () => {
    expect((await call(null, 'GET', '/sync/changes')).status).toBe(401);
    expect((await call(null, 'PUT', `/me/saved/proposal/${proposalId}`)).status).toBe(401);
  });

  it('guardar é idempotente e só aceita conteúdo público', async () => {
    const first = await call('utilizador', 'PUT', `/me/saved/proposal/${proposalId}`);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ targetType: 'proposal', targetId: proposalId });
    expect(first.body.title).toBeTruthy();
    expect((await call('utilizador', 'PUT', `/me/saved/proposal/${proposalId}`)).status).toBe(200);
    expect(await db.savedItem.count({ where: { userId } })).toBe(1);

    // Um rascunho não se guarda, e a resposta não revela que existe.
    const draft = await call('utilizador', 'PUT', `/me/saved/post/${draftPostId}`);
    expect(draft.status).toBe(404);
    const missing = await call(
      'utilizador',
      'PUT',
      `/me/saved/document/00000000-0000-4000-8000-000000000999`,
    );
    expect(missing.status).toBe(404);
  });

  it('a lista mostra o guardado; retirar é idempotente', async () => {
    const list = await call('utilizador', 'GET', '/me/saved');
    expect(list.body.data.map((i: { targetId: string }) => i.targetId)).toEqual([proposalId]);
    expect((await call('utilizador', 'DELETE', `/me/saved/proposal/${proposalId}`)).status).toBe(
      204,
    );
    expect((await call('utilizador', 'DELETE', `/me/saved/proposal/${proposalId}`)).status).toBe(
      204,
    );
    expect((await call('utilizador', 'GET', '/me/saved')).body.data).toEqual([]);
  });

  it('pull incremental: estado completo, depois só o que mudou (incluindo retirados)', async () => {
    const full = await changes();
    expect(full.status).toBe(200);
    expect(full.body.preferences).toMatchObject({ theme: expect.any(String) });
    expect(full.body.saved).toEqual({ upserts: [], deletes: [] });

    // Nada mudou: preferências null e listas vazias.
    const quiet = await changes(full.body.cursor);
    expect(quiet.body.preferences).toBeNull();
    expect(quiet.body.saved).toEqual({ upserts: [], deletes: [] });

    // Noutro "dispositivo": guardar e mudar o tema.
    await call('utilizador', 'PUT', `/me/saved/proposal/${proposalId}`);
    await call('utilizador', 'PATCH', '/me/preferences', { theme: 'dark' });
    const next = await changes(quiet.body.cursor);
    expect(next.body.preferences.theme).toBe('dark');
    expect(next.body.saved.upserts.map((i: { targetId: string }) => i.targetId)).toEqual([
      proposalId,
    ]);
    expect(next.body.saved.deletes).toEqual([]);

    // Retirar: chega como "delete" a quem já o tinha.
    await call('utilizador', 'DELETE', `/me/saved/proposal/${proposalId}`);
    const after = await changes(next.body.cursor);
    expect(after.body.saved.upserts).toEqual([]);
    expect(after.body.saved.deletes).toEqual([{ targetType: 'proposal', targetId: proposalId }]);
  });

  it('preferências: só os campos enviados, com a hora do servidor por campo', async () => {
    const res = await call('utilizador', 'PATCH', '/me/preferences', { fontScale: 1.25 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ fontScale: 1.25, theme: 'dark' });
    const row = await db.userPreferences.findUniqueOrThrow({ where: { userId } });
    const stamps = row.fieldUpdatedAt as Record<string, string>;
    expect(Object.keys(stamps)).toEqual(expect.arrayContaining(['theme', 'fontScale']));
    expect(new Date(stamps.fontScale ?? 0).getTime()).toBeGreaterThanOrEqual(
      new Date(stamps.theme ?? 0).getTime(),
    );

    // Pedido vazio ou valor fora dos limites: recusado.
    expect((await call('utilizador', 'PATCH', '/me/preferences', {})).status).toBe(400);
    expect((await call('utilizador', 'PATCH', '/me/preferences', { fontScale: 5 })).status).toBe(
      400,
    );
  });
});
