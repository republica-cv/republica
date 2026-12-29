/**
 * Adesão ao Movimento Libertário (entrega 2.2; decisão no painel dele desde a 3B.6a) contra
 * a BD real (desenvolvimento): um utilizador local de teste (DEMO, apagado no fim, com tudo
 * o que lhe pertence) pede para ser membro; a direção do movimento decide no painel das
 * organizações, e a equipa da plataforma já não vê os pedidos (ADR-019).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { FIRST_ORGANIZATION_ID } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('membros (integração)', () => {
  let db: Database;
  let app: App;
  const requesterId = randomUUID();
  const principals = new Map<string, Principal>();

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(
    who: string,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) {
    const res = await app.inject({
      method,
      url: `/api/v1${url}`,
      headers: { authorization: `Bearer ${who}` },
      ...(payload && { payload }),
    });
    return { status: res.statusCode, body: res.body ? res.json() : null };
  }
  const MEMBERS = '/console/organizations/libertario/members';
  const listed = async (who: string, status = 'pending') =>
    ((await call(who, 'GET', `${MEMBERS}?status=${status}`)).body?.data ?? []).map(
      (m: { userId: string }) => m.userId,
    );
  const decide = (who: string, body: object) =>
    call(who, 'POST', `${MEMBERS}/${requesterId}/decision`, body);
  const activeMemberRole = () =>
    db.userRole.count({ where: { userId: requesterId, roleKey: 'MEMBER', revokedAt: null } });

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    const demo = async (role: string) =>
      (
        await db.userRole.findFirstOrThrow({
          where: { roleKey: role, revokedAt: null, user: { isDemo: true } },
        })
      ).userId;
    const [adminId, editorId] = [await demo('SUPER_ADMIN'), await demo('EDITOR')];
    await db.user.create({
      data: {
        id: requesterId,
        isDemo: true,
        profile: { create: { displayName: '[DEMO] Pedido de membro (teste)' } },
        roles: { create: { roleKey: 'USER' } },
      },
    });

    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    principals.set('pessoa', { ...s, userId: requesterId, aal: 'aal1', roles: [{ role: 'USER' }] });
    principals.set('admin', { ...s, userId: adminId, aal: 'aal2', roles: [{ role: 'ADMIN' }] });
    // A direção do movimento (organização n.º 1): decide no painel das organizações.
    principals.set('direcao', {
      ...s,
      userId: editorId,
      aal: 'aal2',
      roles: [{ role: 'ORG_ADMIN', scopeOrganizationId: FIRST_ORGANIZATION_ID }],
    });
    principals.set('direcao-propria', {
      ...s,
      userId: requesterId,
      aal: 'aal2',
      roles: [{ role: 'ORG_ADMIN', scopeOrganizationId: FIRST_ORGANIZATION_ID }],
    });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    // Em cascata: pedido, papéis e consentimentos. A auditoria fica (só de acrescento).
    await db.user.deleteMany({ where: { id: requesterId } });
    await app.close();
    await db.$disconnect();
  });

  const ok = { acceptPrinciples: true, consentData: true };

  it('sem pedido: null; pedidos inválidos: 400', async () => {
    expect((await call('pessoa', 'GET', '/me/membership')).body).toEqual({ membership: null });
    for (const body of [
      ok,
      { ...ok, municipality: 'praia', diasporaCountry: 'PT' },
      { ...ok, diasporaCountry: 'CV' },
      { ...ok, municipality: 'nao-existe' },
      { municipality: 'praia', acceptPrinciples: true, consentData: false },
    ]) {
      expect((await call('pessoa', 'POST', '/me/membership', body)).status).toBe(400);
    }
  });

  it('pedido no concelho: pendente, com consentimento; não se pede duas vezes', async () => {
    const res = await call('pessoa', 'POST', '/me/membership', { ...ok, municipality: 'praia' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'pending',
      territory: { municipality: { slug: 'praia' }, diasporaCountry: null },
      decidedAt: null,
      onboarding: [],
    });
    expect(
      await db.consent.count({
        where: { userId: requesterId, type: 'membership', revokedAt: null },
      }),
    ).toBe(1);
    expect(
      (await call('pessoa', 'POST', '/me/membership', { ...ok, municipality: 'praia' })).status,
    ).toBe(409);
  });

  it('quem vê o pedido: a direção do movimento; nem a equipa da plataforma nem outras contas', async () => {
    expect(await listed('direcao')).toContain(requesterId);
    expect((await call('admin', 'GET', MEMBERS)).status).toBe(404);
    expect((await call('pessoa', 'GET', MEMBERS)).status).toBe(404);
    // A rota antiga da plataforma já não existe.
    expect((await call('admin', 'GET', '/admin/memberships')).status).toBe(404);
  });

  it('decidir: só a direção, nunca o próprio pedido; aprovar dá o papel MEMBER', async () => {
    expect((await decide('admin', { decision: 'approve' })).status).toBe(404);
    expect((await decide('pessoa', { decision: 'approve' })).status).toBe(404);
    expect((await decide('direcao-propria', { decision: 'approve' })).status).toBe(403);

    const res = await decide('direcao', { decision: 'approve' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'approved',
      displayName: '[DEMO] Pedido de membro (teste)',
    });
    expect(await activeMemberRole()).toBe(1);
    // Quem pediu é notificado da decisão (2.5).
    expect(
      await db.notification.count({ where: { userId: requesterId, type: 'membership.approved' } }),
    ).toBe(1);
    expect((await decide('direcao', { decision: 'reject' })).status).toBe(409);
    expect(
      await db.auditLog.count({
        where: {
          action: 'organization.filiation.approve',
          entityId: FIRST_ORGANIZATION_ID,
          after: { path: ['userId'], equals: requesterId },
        },
      }),
    ).toBe(1);
  });

  it('acolhimento: passos guardados no servidor (retomável noutro dispositivo), idempotente', async () => {
    expect(
      (await call('pessoa', 'PATCH', '/me/membership/onboarding', { step: 'welcome' })).body
        .onboarding,
    ).toEqual(['welcome']);
    const again = await call('pessoa', 'PATCH', '/me/membership/onboarding', { step: 'welcome' });
    expect(again.body.onboarding).toEqual(['welcome']);
    const both = await call('pessoa', 'PATCH', '/me/membership/onboarding', { step: 'principles' });
    expect(both.body.onboarding).toEqual(['welcome', 'principles']);
    expect((await call('pessoa', 'GET', '/me/membership')).body.membership.onboarding).toEqual([
      'welcome',
      'principles',
    ]);
  });

  it('deixar de ser membro: retira o papel e o consentimento (idempotente)', async () => {
    expect((await call('pessoa', 'DELETE', '/me/membership')).status).toBe(204);
    expect(await activeMemberRole()).toBe(0);
    expect(
      await db.consent.count({
        where: { userId: requesterId, type: 'membership', revokedAt: null },
      }),
    ).toBe(0);
    expect((await call('pessoa', 'GET', '/me/membership')).body.membership.status).toBe(
      'cancelled',
    );
    expect((await call('pessoa', 'DELETE', '/me/membership')).status).toBe(204);
    expect(
      (await call('pessoa', 'PATCH', '/me/membership/onboarding', { step: 'explore' })).status,
    ).toBe(404);
  });

  it('diáspora: a direção decide; a recusa mostra o motivo', async () => {
    const res = await call('pessoa', 'POST', '/me/membership', { ...ok, diasporaCountry: 'pt' });
    expect(res.status).toBe(201);
    expect(res.body.territory).toEqual({ municipality: null, diasporaCountry: 'PT' });
    expect(await listed('direcao')).toContain(requesterId);

    const rejected = await decide('direcao', {
      decision: 'reject',
      note: '[DEMO] Motivo de teste',
    });
    expect(rejected.body.status).toBe('rejected');
    expect(await activeMemberRole()).toBe(0);
    const mine = (await call('pessoa', 'GET', '/me/membership')).body.membership;
    expect(mine).toMatchObject({ status: 'rejected', decisionNote: '[DEMO] Motivo de teste' });
  });

  it('quem só segue o movimento não é membro aqui, mas pode pedir a adesão', async () => {
    const LINK = '/me/organizations/libertario/link';
    const follow = await call('pessoa', 'PUT', '/me/organizations/libertario/follow', {
      consentData: true,
    });
    expect(follow.body).toMatchObject({ kind: 'supporter', status: 'approved' });
    expect((await call('pessoa', 'GET', '/me/membership')).body).toEqual({ membership: null });
    // Cancelar a adesão não deixa de seguir; sem adesão, não há acolhimento.
    expect((await call('pessoa', 'DELETE', '/me/membership')).status).toBe(204);
    expect((await call('pessoa', 'GET', LINK)).body.link).toMatchObject({ kind: 'supporter' });
    expect(
      (await call('pessoa', 'PATCH', '/me/membership/onboarding', { step: 'explore' })).status,
    ).toBe(404);

    const res = await call('pessoa', 'POST', '/me/membership', { ...ok, municipality: 'praia' });
    expect(res.status).toBe(201);
    expect((await call('pessoa', 'GET', LINK)).body.link).toMatchObject({
      kind: 'member',
      status: 'pending',
    });
  });
});
