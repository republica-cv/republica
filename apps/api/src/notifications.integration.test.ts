/**
 * Notificações (entrega 2.5) contra a BD real (desenvolvimento): duas contas locais de
 * teste (DEMO) numa proposta pública do seed; moderação e administração simuladas com
 * contas DEMO do seed. Tudo o que o teste cria é apagado no fim (em cascata).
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

describe.skipIf(!databaseUrl)('notificações (integração)', () => {
  let db: Database;
  let app: App;
  let proposal: { id: string; slug: string; title: string };
  const authorId = randomUUID();
  const readerId = randomUUID();
  const principals = new Map<string, Principal>();
  let commentId = '';

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };
  async function call(who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) {
    const res = await app.inject({
      method,
      url: `/api/v1${url}`,
      headers: { authorization: `Bearer ${who}` },
      ...(payload && { payload }),
    });
    return { status: res.statusCode, body: res.body ? res.json() : null };
  }
  const mine = async () =>
    (await call('autor', 'GET', '/me/notifications')).body.data as {
      id: string;
      type: string;
      data: Record<string, unknown>;
      readAt: string | null;
    }[];
  const reply = (body: string) =>
    call('leitor', 'POST', '/me/comments', { proposalId: proposal.id, parentId: commentId, body });

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    proposal = await db.proposal.findFirstOrThrow({
      where: {
        visibility: 'public',
        deletedAt: null,
        publishedAt: { not: null },
        status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
      },
      select: { id: true, slug: true, title: true },
    });
    for (const [id, name] of [
      [authorId, '[DEMO] Autora (notificações)'],
      [readerId, '[DEMO] Leitor (notificações)'],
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
    principals.set('admin', {
      ...s,
      userId: await demo('SUPER_ADMIN'),
      aal: 'aal2',
      roles: [{ role: 'ADMIN' }],
    });
    app = await buildTestApp({ db, auth: fakeAuth });
    commentId = (
      await call('autor', 'POST', '/me/comments', {
        proposalId: proposal.id,
        body: '[DEMO] Comentário (notificações)',
      })
    ).body.id;
  });

  afterAll(async () => {
    await db.comment.deleteMany({ where: { authorId: { in: [authorId, readerId] } } });
    await db.user.deleteMany({ where: { id: { in: [authorId, readerId] } } });
    await app.close();
    await db.$disconnect();
  });

  it('uma resposta notifica quem escreveu; contar e marcar como lidas', async () => {
    expect((await reply('[DEMO] Resposta 1')).status).toBe(201);
    const [first] = await mine();
    expect(first).toMatchObject({
      type: 'comment.reply',
      readAt: null,
      data: {
        proposalSlug: proposal.slug,
        proposalTitle: proposal.title,
        actorName: '[DEMO] Leitor (notificações)',
      },
    });
    expect((await call('autor', 'GET', '/me/notifications/unread-count')).body).toEqual({
      count: 1,
    });
    // Quem respondeu não é notificado.
    expect(await db.notification.count({ where: { userId: readerId } })).toBe(0);
    // Ninguém marca as de outra pessoa.
    await call('leitor', 'POST', '/me/notifications/read', { all: true });
    expect((await call('autor', 'GET', '/me/notifications/unread-count')).body.count).toBe(1);

    expect(
      (await call('autor', 'POST', '/me/notifications/read', { ids: [first?.id] })).status,
    ).toBe(204);
    expect((await call('autor', 'GET', '/me/notifications/unread-count')).body.count).toBe(0);
    expect((await call('autor', 'GET', '/me/notifications?unread=true')).body.data).toEqual([]);
  });

  it('preferências: valores por defeito, desligar respostas; segurança não se desliga', async () => {
    const defaults = (await call('autor', 'GET', '/me/notification-preferences')).body.data;
    expect(defaults).toEqual([
      { category: 'replies', inApp: true, email: false, locked: false },
      { category: 'membership', inApp: true, email: true, locked: false },
      { category: 'moderation', inApp: true, email: true, locked: false },
      { category: 'security', inApp: true, email: true, locked: true },
      { category: 'following', inApp: true, email: false, locked: false },
      { category: 'events', inApp: true, email: true, locked: false },
      { category: 'volunteering', inApp: true, email: true, locked: false },
      { category: 'organizations', inApp: true, email: true, locked: false },
    ]);
    const updated = await call('autor', 'PUT', '/me/notification-preferences', {
      data: [
        { category: 'replies', inApp: false },
        { category: 'security', inApp: false, email: false },
      ],
    });
    expect(updated.body.data[0]).toMatchObject({ category: 'replies', inApp: false });
    expect(updated.body.data[3]).toMatchObject({ category: 'security', inApp: true, email: true });

    const before = (await mine()).length;
    await reply('[DEMO] Resposta 2');
    expect((await mine()).length).toBe(before);
  });

  it('moderação e conta: ocultado (com motivo), restaurado, suspensa e reativada', async () => {
    await call('moderador', 'POST', `/admin/moderation/comments/${commentId}/hide`, {
      category: 'off_topic',
    });
    await call('moderador', 'POST', `/admin/moderation/comments/${commentId}/restore`);
    await call('admin', 'POST', `/admin/users/${authorId}/suspend`, { reason: '[DEMO] teste' });
    await call('admin', 'POST', `/admin/users/${authorId}/reactivate`);
    const types = (await mine()).map((n) => n.type);
    expect(types.slice(0, 4)).toEqual([
      'account.reactivated',
      'account.suspended',
      'comment.restored',
      'comment.hidden',
    ]);
    const hidden = (await mine()).find((n) => n.type === 'comment.hidden');
    expect(hidden?.data).toMatchObject({ reason: 'off_topic', proposalSlug: proposal.slug });
  });
});
