/**
 * Membros (entrega 2.2) contra a BD real (desenvolvimento): um utilizador local de teste
 * (DEMO, apagado no fim, com tudo o que lhe pertence) pede para ser membro; aprovadores
 * simulados com âmbitos diferentes decidem. Autenticação simulada.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Principal } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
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
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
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
  const listed = async (who: string, status = 'pending') =>
    ((await call(who, 'GET', `/admin/memberships?status=${status}`)).body?.data ?? []).map(
      (m: { userId: string }) => m.userId,
    );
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
    const praia = await db.municipality.findUniqueOrThrow({ where: { slug: 'praia' } });
    const sal = await db.municipality.findUniqueOrThrow({ where: { slug: 'sal' } });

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
    // A mesma pessoa que pede, mas com papel de administração: não decide o próprio pedido.
    principals.set('admin-proprio', {
      ...s,
      userId: requesterId,
      aal: 'aal2',
      roles: [{ role: 'ADMIN' }],
    });
    principals.set('coord-praia', {
      ...s,
      userId: editorId,
      aal: 'aal2',
      roles: [{ role: 'LOCAL_COORDINATOR', scopeMunicipalityId: praia.id }],
    });
    principals.set('coord-sal', {
      ...s,
      userId: editorId,
      aal: 'aal2',
      roles: [{ role: 'LOCAL_COORDINATOR', scopeMunicipalityId: sal.id }],
    });
    principals.set('regional-santiago', {
      ...s,
      userId: editorId,
      aal: 'aal2',
      roles: [{ role: 'REGIONAL_ADMIN', scopeRegionId: praia.regionId }],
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

  it('quem vê o pedido: admin, coordenador do concelho e admin da ilha; não o de outro concelho', async () => {
    expect(await listed('admin')).toContain(requesterId);
    expect(await listed('coord-praia')).toContain(requesterId);
    expect(await listed('regional-santiago')).toContain(requesterId);
    expect(await listed('coord-sal')).not.toContain(requesterId);
    expect((await call('pessoa', 'GET', '/admin/memberships')).status).toBe(403);
  });

  it('decidir: fora do âmbito 404; o coordenador do concelho aprova e dá o papel MEMBER', async () => {
    const decide = (who: string, body: object) =>
      call(who, 'POST', `/admin/memberships/${requesterId}/decision`, body);
    expect((await decide('coord-sal', { decision: 'approve' })).status).toBe(404);
    expect((await decide('pessoa', { decision: 'approve' })).status).toBe(403);
    expect((await decide('admin-proprio', { decision: 'approve' })).status).toBe(403);

    const res = await decide('coord-praia', { decision: 'approve' });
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
    expect((await decide('admin', { decision: 'reject' })).status).toBe(409);
    expect(
      await db.auditLog.count({ where: { action: 'membership.approve', entityId: requesterId } }),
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

  it('diáspora: só papéis nacionais decidem; a recusa mostra o motivo', async () => {
    const res = await call('pessoa', 'POST', '/me/membership', { ...ok, diasporaCountry: 'pt' });
    expect(res.status).toBe(201);
    expect(res.body.territory).toEqual({ municipality: null, diasporaCountry: 'PT' });
    expect(await listed('coord-praia')).not.toContain(requesterId);
    expect(await listed('regional-santiago')).not.toContain(requesterId);
    expect(
      (
        await call('coord-praia', 'POST', `/admin/memberships/${requesterId}/decision`, {
          decision: 'approve',
        })
      ).status,
    ).toBe(404);

    const rejected = await call('admin', 'POST', `/admin/memberships/${requesterId}/decision`, {
      decision: 'reject',
      note: '[DEMO] Motivo de teste',
    });
    expect(rejected.body.status).toBe('rejected');
    expect(await activeMemberRole()).toBe(0);
    const mine = (await call('pessoa', 'GET', '/me/membership')).body.membership;
    expect(mine).toMatchObject({ status: 'rejected', decisionNote: '[DEMO] Motivo de teste' });
  });
});
