/**
 * Ágora (entrega 2.8) contra a BD real (desenvolvimento): publicar, comentar, apoiar e
 * seguir um debate (com o aviso a quem segue), grupos (qualquer membro cria, qualquer conta
 * entra e sai) e moderação de debates e grupos, com auditoria. As pessoas são contas de
 * teste (DEMO); a moderação usa a moderadora DEMO do seed. Tudo o que o teste cria é
 * apagado no fim (a auditoria fica: é só de acrescento).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import type { Debate, DebateSummary, Group } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Ágora (integração)', () => {
  let db: Database;
  let app: App;
  const ana = randomUUID();
  const bruno = randomUUID();
  const membro = randomUUID();
  const principals = new Map<string, Principal>();
  const debates: string[] = [];
  const groups: string[] = [];

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(
    who: string | null,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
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

  async function openDebate(who: string, fields: object = {}): Promise<Debate> {
    const res = await call(who, 'POST', '/me/debates', {
      title: '[DEMO] Debate de teste da Ágora',
      body: '[DEMO] Texto do debate de teste.',
      ...fields,
    });
    expect(res.status).toBe(201);
    debates.push(res.body.id);
    return res.body;
  }
  const notificationsOf = (userId: string, type: string) =>
    db.notification.count({ where: { userId, type } });

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [ana, '[DEMO] Ana (teste da Ágora)'],
      [bruno, '[DEMO] Bruno (teste da Ágora)'],
      [membro, '[DEMO] Membro (teste da Ágora)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    const moderatorId = (
      await db.userRole.findFirstOrThrow({
        where: { roleKey: 'MODERATOR', revokedAt: null, user: { isDemo: true } },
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
    principals.set('moderadora', {
      ...s,
      userId: moderatorId,
      aal: 'aal2',
      roles: [{ role: 'MODERATOR' }],
    });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    // Comentários, apoios, seguidores e denúncias caem com os debates e os grupos.
    await db.debate.deleteMany({ where: { id: { in: debates } } });
    await db.group.deleteMany({ where: { id: { in: groups } } });
    await db.notification.deleteMany({ where: { userId: { in: [ana, bruno, membro] } } });
    await db.user.deleteMany({ where: { id: { in: [ana, bruno, membro] } } });
    await app.close();
    await db.$disconnect();
  });

  it('publicar, comentar, apoiar e seguir um debate; quem segue fica a saber', async () => {
    const debate = await openDebate('ana');
    expect(debate).toMatchObject({
      status: 'visible',
      followerCount: 1,
      me: { mine: true, following: true, endorsed: false },
      author: { displayName: '[DEMO] Ana (teste da Ágora)' },
    });

    // Bruno apoia e segue; Ana não sabe quem (só as contagens).
    expect((await call('bruno', 'PUT', `/me/endorsements/debates/${debate.id}`)).body).toEqual({
      endorsed: true,
      supportCount: 1,
    });
    expect((await call('bruno', 'PUT', `/me/follows/debates/${debate.id}`)).body).toEqual({
      following: true,
      followerCount: 2,
    });

    // Bruno comenta: Ana (que segue) recebe o aviso; Bruno não se avisa a si próprio.
    const comment = await call('bruno', 'POST', '/me/comments', {
      debateId: debate.id,
      body: '[DEMO] Um comentário no debate.',
    });
    expect(comment.status).toBe(201);
    expect(await notificationsOf(ana, 'debate.comment')).toBe(1);
    expect(await notificationsOf(bruno, 'debate.comment')).toBe(0);
    // Ana responde: Bruno recebe a resposta (e não também o aviso de seguidor).
    await call('ana', 'POST', '/me/comments', {
      debateId: debate.id,
      parentId: comment.body.id,
      body: '[DEMO] Obrigada.',
    });
    expect(await notificationsOf(bruno, 'comment.reply')).toBe(1);
    expect(await notificationsOf(bruno, 'debate.comment')).toBe(0);

    const thread = await call(null, 'GET', `/debates/${debate.slug}/comments`);
    expect(thread.body.data).toHaveLength(1);
    expect(thread.body.data[0].replies).toHaveLength(1);

    // Na lista, com atividade recente: no topo, com as contagens.
    const active = (await call(null, 'GET', '/debates?sort=active&limit=100')).body
      .data as DebateSummary[];
    expect(active[0]).toMatchObject({ id: debate.id, commentCount: 2, supportCount: 1 });
    expect(active[0]?.excerpt).toBe('[DEMO] Texto do debate de teste.');

    // Deixar de seguir e retirar o apoio (idempotentes).
    await call('bruno', 'DELETE', `/me/follows/debates/${debate.id}`);
    expect((await call('bruno', 'DELETE', `/me/follows/debates/${debate.id}`)).body).toEqual({
      following: false,
      followerCount: 1,
    });
    expect(
      (await call('bruno', 'DELETE', `/me/endorsements/debates/${debate.id}`)).body.supportCount,
    ).toBe(0);
  });

  it('apagar: só o autor; o texto desaparece, sai das listas e já não se comenta', async () => {
    const debate = await openDebate('ana', { title: '[DEMO] Debate a apagar' });
    expect((await call('bruno', 'DELETE', `/me/debates/${debate.id}`)).status).toBe(404);
    expect((await call('ana', 'DELETE', `/me/debates/${debate.id}`)).status).toBe(204);
    const detail = (await call(null, 'GET', `/debates/${debate.slug}`)).body as Debate;
    expect(detail).toMatchObject({ status: 'deleted', body: null });
    const list = (await call(null, 'GET', '/debates?sort=recent&limit=100')).body
      .data as DebateSummary[];
    expect(list.map((d) => d.id)).not.toContain(debate.id);
    const comment = await call('bruno', 'POST', '/me/comments', {
      debateId: debate.id,
      body: 'x',
    });
    expect(comment.status).toBe(404);
  });

  it('grupos: qualquer conta cria; qualquer conta entra e sai; debates no grupo só de quem é membro', async () => {
    // Ágora global (2026-12-29): qualquer conta cria grupos, não só os membros do movimento.
    const byAccount = await call('ana', 'POST', '/me/groups', {
      name: '[DEMO] Grupo de uma conta',
      description: '[DEMO] Criado por uma conta sem adesão.',
    });
    expect(byAccount.status).toBe(201);
    groups.push((byAccount.body as Group).id);
    const created = await call('membro', 'POST', '/me/groups', {
      name: '[DEMO] Grupo de teste da Ágora',
      description: '[DEMO] Um grupo sobre qualquer coisa.',
    });
    expect(created.status).toBe(201);
    const group = created.body as Group;
    groups.push(group.id);
    expect(group).toMatchObject({ memberCount: 1, me: { member: true, role: 'owner' } });

    const joined = (await call('ana', 'PUT', `/me/groups/${group.id}/membership`)).body as Group;
    expect(joined).toMatchObject({ memberCount: 2, me: { member: true, role: 'member' } });

    const inGroup = await openDebate('ana', { title: '[DEMO] No grupo', groupId: group.id });
    expect(inGroup.group).toEqual({ slug: group.slug, name: group.name });
    const outsider = await call('bruno', 'POST', '/me/debates', {
      title: '[DEMO] Não sou do grupo',
      body: 'x',
      groupId: group.id,
    });
    expect(outsider.body.error.details).toEqual([{ path: 'body.groupId', issue: 'not_member' }]);

    const filtered = (await call(null, 'GET', `/debates?group=${group.slug}`)).body
      .data as DebateSummary[];
    expect(filtered.map((d) => d.id)).toEqual([inGroup.id]);
    expect((await call(null, 'GET', `/groups/${group.slug}`)).body.debateCount).toBe(1);

    const left = (await call('ana', 'DELETE', `/me/groups/${group.id}/membership`)).body as Group;
    expect(left).toMatchObject({ memberCount: 1, me: { member: false, role: null } });
  });

  it('denunciar e moderar debates e grupos: ocultar com motivo, restaurar, auditoria e aviso', async () => {
    const debate = await openDebate('ana', { title: '[DEMO] Debate a denunciar' });
    const own = await call('ana', 'POST', '/me/reports', { debateId: debate.id, category: 'spam' });
    expect(own.body.error.details).toEqual([{ path: 'body.debateId', issue: 'own' }]);
    expect(
      (await call('bruno', 'POST', '/me/reports', { debateId: debate.id, category: 'spam' }))
        .status,
    ).toBe(202);

    expect((await call('bruno', 'GET', '/admin/moderation/debates')).status).toBe(403);
    const queue = (await call('moderadora', 'GET', '/admin/moderation/debates?limit=100')).body;
    const item = queue.data.find((i: { debate: { id: string } }) => i.debate.id === debate.id);
    expect(item.reports).toMatchObject({ open: 1, categories: { spam: 1 } });
    // Quem denunciou nunca aparece.
    expect(JSON.stringify(queue)).not.toContain(bruno);

    const hidden = await call('moderadora', 'POST', `/admin/moderation/debates/${debate.id}/hide`, {
      category: 'spam',
    });
    expect(hidden.body.debate).toMatchObject({ status: 'hidden', hiddenReason: 'spam' });
    expect((await call(null, 'GET', `/debates/${debate.slug}`)).body).toMatchObject({
      status: 'hidden',
      body: null,
      hiddenReason: 'spam',
    });
    expect((await call(null, 'GET', `/debates/${debate.slug}/comments`)).status).toBe(404);
    expect(await notificationsOf(ana, 'debate.hidden')).toBe(1);
    await call('moderadora', 'POST', `/admin/moderation/debates/${debate.id}/restore`);
    expect((await call(null, 'GET', `/debates/${debate.slug}`)).body.status).toBe('visible');
    expect(await notificationsOf(ana, 'debate.restored')).toBe(1);

    const actions = await db.auditLog.findMany({
      where: { entityType: 'debate', entityId: debate.id },
      select: { action: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(actions.map((a) => a.action)).toEqual(['debate.hide', 'debate.restore']);

    // Grupos: o mesmo circuito.
    const group = (
      await call('membro', 'POST', '/me/groups', {
        name: '[DEMO] Grupo a denunciar',
        description: '[DEMO] x',
      })
    ).body as Group;
    groups.push(group.id);
    await call('bruno', 'POST', '/me/reports', { groupId: group.id, category: 'off_topic' });
    await call('moderadora', 'POST', `/admin/moderation/groups/${group.id}/hide`, {
      category: 'off_topic',
    });
    expect((await call(null, 'GET', `/groups/${group.slug}`)).status).toBe(404);
    expect(await notificationsOf(membro, 'group.hidden')).toBe(1);
  });
});
