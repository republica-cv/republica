/**
 * Comentários, denúncias e moderação (entrega 2.4) contra a BD real (desenvolvimento).
 * Duas contas locais de teste (DEMO) comentam numa proposta pública do seed; a moderação
 * e a administração são simuladas com contas DEMO do seed (para a auditoria). Tudo o que
 * o teste cria é apagado no fim (a auditoria fica: é só de acrescento).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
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

describe.skipIf(!databaseUrl)('comentários e moderação (integração)', () => {
  let db: Database;
  let app: App;
  let proposal: { id: string; slug: string };
  const authorId = randomUUID();
  const readerId = randomUUID();
  const principals = new Map<string, Principal>();
  let firstId = '';

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(
    who: string | null,
    method: 'GET' | 'POST' | 'DELETE',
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
  const thread = async (who: string | null = null) =>
    (await call(who, 'GET', `/proposals/${proposal.slug}/comments`)).body.data as {
      id: string;
      status: string;
      body: string | null;
      mine: boolean;
      author: { displayName: string | null } | null;
      replies: { id: string; body: string | null }[];
    }[];
  const queue = async (view = 'reported') =>
    (await call('moderador', 'GET', `/admin/moderation/comments?view=${view}`)).body.data as {
      comment: { id: string };
      reports: { open: number; categories: Record<string, number> };
    }[];

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    proposal = await db.proposal.findFirstOrThrow({
      where: {
        visibility: 'public',
        deletedAt: null,
        publishedAt: { not: null },
        status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
      },
      select: { id: true, slug: true },
    });
    for (const [id, name] of [
      [authorId, '[DEMO] Autor (teste)'],
      [readerId, '[DEMO] Leitor (teste)'],
    ] as const) {
      await db.user.create({
        data: {
          id,
          isDemo: true,
          profile: { create: { displayName: name } },
          roles: { create: { roleKey: 'USER' } },
        },
      });
    }
    const demo = async (role: string) =>
      (
        await db.userRole.findFirstOrThrow({
          where: { roleKey: role, revokedAt: null, user: { isDemo: true } },
        })
      ).userId;
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    principals.set('autor', { ...s, userId: authorId, aal: 'aal1', roles: [{ role: 'USER' }] });
    principals.set('leitor', { ...s, userId: readerId, aal: 'aal1', roles: [{ role: 'USER' }] });
    principals.set('moderador', {
      ...s,
      userId: await demo('MODERATOR'),
      aal: 'aal2',
      roles: [{ role: 'MODERATOR' }],
    });
    const adminId = await demo('SUPER_ADMIN');
    principals.set('admin', { ...s, userId: adminId, aal: 'aal2', roles: [{ role: 'ADMIN' }] });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    // Os comentários ficariam sem autor ao apagar a conta: apagam-se primeiro (e as
    // denúncias vão com eles).
    await db.comment.deleteMany({ where: { authorId: { in: [authorId, readerId] } } });
    await db.user.deleteMany({ where: { id: { in: [authorId, readerId] } } });
    await app.close();
    await db.$disconnect();
  });

  it('comentar e responder (um nível); validações', async () => {
    const first = await call('autor', 'POST', '/me/comments', {
      proposalId: proposal.id,
      body: '  [DEMO] Primeiro comentário  ',
    });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      body: '[DEMO] Primeiro comentário',
      mine: true,
      parentId: null,
    });
    firstId = first.body.id;

    const reply = await call('leitor', 'POST', '/me/comments', {
      proposalId: proposal.id,
      parentId: firstId,
      body: '[DEMO] Resposta',
    });
    expect(reply.status).toBe(201);
    expect(
      (
        await call('autor', 'POST', '/me/comments', {
          proposalId: proposal.id,
          parentId: reply.body.id,
          body: 'x',
        })
      ).status,
    ).toBe(400);
    expect(
      (await call('autor', 'POST', '/me/comments', { proposalId: proposal.id, body: '   ' }))
        .status,
    ).toBe(400);
    expect(
      (await call('autor', 'POST', '/me/comments', { proposalId: randomUUID(), body: 'x' })).status,
    ).toBe(404);
    expect(
      (await call(null, 'POST', '/me/comments', { proposalId: proposal.id, body: 'x' })).status,
    ).toBe(401);
  });

  it('lista pública com respostas; com sessão marca os meus', async () => {
    const mine = (await thread()).find((c) => c.id === firstId);
    expect(mine).toMatchObject({ mine: false, author: { displayName: '[DEMO] Autor (teste)' } });
    expect(mine?.replies.map((r) => r.body)).toEqual(['[DEMO] Resposta']);
    expect((await thread('autor')).find((c) => c.id === firstId)?.mine).toBe(true);
  });

  it('denunciar: uma vez por pessoa; nunca o próprio; a moderação não vê quem denunciou', async () => {
    const report = { commentId: firstId, category: 'spam', note: '[DEMO] nota' };
    expect((await call('leitor', 'POST', '/me/reports', report)).status).toBe(202);
    expect(
      (await call('leitor', 'POST', '/me/reports', { ...report, category: 'threat' })).status,
    ).toBe(202);
    expect((await call('autor', 'POST', '/me/reports', report)).status).toBe(400);

    const res = await call('moderador', 'GET', '/admin/moderation/comments');
    const item = (res.body.data as { comment: { id: string }; reports: unknown }[]).find(
      (i) => i.comment.id === firstId,
    );
    expect(item?.reports).toEqual({ open: 1, categories: { spam: 1 }, notes: ['[DEMO] nota'] });
    expect(res.raw).not.toContain(readerId);
    expect((await call('leitor', 'GET', '/admin/moderation/comments')).status).toBe(403);
  });

  it('ocultar (com motivo) e restaurar: o público vê o aviso; tudo na auditoria', async () => {
    const hidden = await call('moderador', 'POST', `/admin/moderation/comments/${firstId}/hide`, {
      category: 'spam',
    });
    expect(hidden.body.comment).toMatchObject({ status: 'hidden', hiddenReason: 'spam' });
    expect(hidden.body.reports.open).toBe(0);
    expect((await thread()).find((c) => c.id === firstId)).toMatchObject({
      status: 'hidden',
      body: null,
    });
    expect((await queue('hidden')).map((i) => i.comment.id)).toContain(firstId);
    expect(
      (
        await call('moderador', 'POST', `/admin/moderation/comments/${firstId}/hide`, {
          category: 'spam',
        })
      ).status,
    ).toBe(409);

    const restored = await call(
      'moderador',
      'POST',
      `/admin/moderation/comments/${firstId}/restore`,
    );
    expect(restored.body.comment.status).toBe('visible');
    expect(
      await db.auditLog.count({
        where: { entityId: firstId, action: { in: ['comment.hide', 'comment.restore'] } },
      }),
    ).toBe(2);
  });

  it('manter: as denúncias saem da fila e o comentário fica', async () => {
    const other = await call('autor', 'POST', '/me/comments', {
      proposalId: proposal.id,
      body: '[DEMO] Outro',
    });
    await call('leitor', 'POST', '/me/reports', {
      commentId: other.body.id,
      category: 'off_topic',
    });
    expect((await queue()).map((i) => i.comment.id)).toContain(other.body.id);
    const kept = await call(
      'moderador',
      'POST',
      `/admin/moderation/comments/${other.body.id}/dismiss`,
    );
    expect(kept.body.comment.status).toBe('visible');
    expect((await queue()).map((i) => i.comment.id)).not.toContain(other.body.id);
  });

  it('apagar o próprio comentário: sem texto, as respostas ficam; de outra pessoa: 404', async () => {
    expect((await call('leitor', 'DELETE', `/me/comments/${firstId}`)).status).toBe(404);
    expect((await call('autor', 'DELETE', `/me/comments/${firstId}`)).status).toBe(204);
    expect((await call('autor', 'DELETE', `/me/comments/${firstId}`)).status).toBe(204);
    const deleted = (await thread()).find((c) => c.id === firstId);
    expect(deleted).toMatchObject({ status: 'deleted', body: null });
    expect(deleted?.replies).toHaveLength(1);
  });

  it('suspender: só com user:manage, nunca a própria conta; bloqueia e reativa', async () => {
    const reason = { reason: '[DEMO] Teste de suspensão' };
    expect(
      (await call('moderador', 'POST', `/admin/users/${authorId}/suspend`, reason)).status,
    ).toBe(403);
    const admin = principals.get('admin');
    expect(
      (await call('admin', 'POST', `/admin/users/${admin?.userId}/suspend`, reason)).status,
    ).toBe(403);

    expect((await call('admin', 'POST', `/admin/users/${authorId}/suspend`, reason)).status).toBe(
      204,
    );
    expect((await db.user.findUniqueOrThrow({ where: { id: authorId } })).status).toBe('suspended');
    expect((await call('admin', 'POST', `/admin/users/${authorId}/reactivate`)).status).toBe(204);
    expect((await db.user.findUniqueOrThrow({ where: { id: authorId } })).status).toBe('active');
    expect(
      await db.auditLog.count({
        where: { entityId: authorId, action: { in: ['user.suspend', 'user.reactivate'] } },
      }),
    ).toBe(2);
  });
});
