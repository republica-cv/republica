/**
 * Filiados e simpatizantes por organização (ADR-019, entrega 3B.6a) contra a BD real
 * (desenvolvimento): seguir é imediato; a filiação pede-se e a direção decide no painel
 * dela; nos partidos, a declaração (art. 13.º) e uma só filiação ativa (art. 14.º), sem
 * dizer onde. A equipa da plataforma e as outras organizações não veem membros. Tudo o que
 * o teste cria é DEMO e apagado (a auditoria é só de acrescento e fica).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal, RoleGrant } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import type { Notifier, NotifyEvent } from './notifications/notifier.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Filiados e simpatizantes por organização (integração)', () => {
  let db: Database;
  let app: App;
  const run = Date.now().toString(36);
  const cidada = randomUUID(); // segue, pede filiação
  const direcaoA = randomUUID(); // direção do partido A
  const direcaoB = randomUUID(); // direção do partido B
  const plataforma = randomUUID(); // equipa da plataforma (ADMIN)
  const users = [cidada, direcaoA, direcaoB, plataforma];
  const orgIds: string[] = [];
  const principals = new Map<string, Principal>();
  const sent: NotifyEvent[] = [];
  const notifier: Notifier = { notify: async (events) => void sent.push(...events) };

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };
  function as(key: string, userId: string, roles: RoleGrant[] = [], aal: 'aal1' | 'aal2' = 'aal2') {
    principals.set(key, {
      userId,
      sessionId: '00000000-0000-4000-8000-000000000000',
      aal,
      roles: [{ role: 'USER' }, ...roles],
    });
  }
  async function call(who: string | null, method: string, url: string, payload?: object) {
    const res = await app.inject({
      method: method as 'GET',
      url: `/api/v1${url}`,
      ...(who && { headers: { authorization: `Bearer ${who}` } }),
      ...(payload && { payload }),
    });
    return { status: res.statusCode, body: res.body ? res.json() : null };
  }
  async function org(kind: 'party' | 'association', name: string) {
    const row = await db.organization.create({
      data: {
        slug: `demo-membros-${kind}-${name.toLowerCase()}-${run}`,
        kind,
        name: `[DEMO] ${name} ${run}`,
        status: 'verified',
        verifiedAt: new Date(),
        isDemo: true,
      },
      select: { id: true, slug: true },
    });
    orgIds.push(row.id);
    return row;
  }

  let partidoA = { id: '', slug: '' };
  let partidoB = { id: '', slug: '' };
  let associacao = { id: '', slug: '' };
  const filiation = {
    municipality: 'praia',
    acceptPrinciples: true,
    consentData: true,
    partyDeclaration: true,
  };

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [cidada, '[DEMO] Cidadã (teste dos membros)'],
      [direcaoA, '[DEMO] Direção A (teste dos membros)'],
      [direcaoB, '[DEMO] Direção B (teste dos membros)'],
      [plataforma, '[DEMO] Plataforma (teste dos membros)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    partidoA = await org('party', 'Alfa');
    partidoB = await org('party', 'Beta');
    associacao = await org('association', 'Gama');
    as('cidada', cidada);
    as('direcao-a', direcaoA, [{ role: 'ORG_ADMIN', scopeOrganizationId: partidoA.id }]);
    as(
      'direcao-a-aal1',
      direcaoA,
      [{ role: 'ORG_ADMIN', scopeOrganizationId: partidoA.id }],
      'aal1',
    );
    as('direcao-b', direcaoB, [{ role: 'ORG_ADMIN', scopeOrganizationId: partidoB.id }]);
    as('plataforma', plataforma, [{ role: 'ADMIN' }]);
    app = await buildTestApp({ db, auth: fakeAuth, notifier });
  }, 90_000);

  afterAll(async () => {
    await db.consent.deleteMany({ where: { userId: { in: users } } });
    await db.organizationMember.deleteMany({ where: { userId: { in: users } } });
    await db.organization.deleteMany({ where: { id: { in: orgIds } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
    await db.$disconnect();
  }, 90_000);

  it('seguir é imediato, com consentimento desta organização; deixar de seguir retira-o', async () => {
    expect((await call('cidada', 'GET', `/me/organizations/${partidoB.slug}/link`)).body).toEqual({
      link: null,
    });
    const follow = await call('cidada', 'PUT', `/me/organizations/${partidoB.slug}/follow`, {
      consentData: true,
    });
    expect(follow.status).toBe(200);
    expect(follow.body).toMatchObject({ kind: 'supporter', status: 'approved' });
    // Idempotente.
    expect(
      (
        await call('cidada', 'PUT', `/me/organizations/${partidoB.slug}/follow`, {
          consentData: true,
        })
      ).body.status,
    ).toBe('approved');
    expect(
      await db.consent.count({
        where: { userId: cidada, organizationId: partidoB.id, revokedAt: null },
      }),
    ).toBe(1);
    // Deixar de seguir: cancela e retira o consentimento desta organização (idempotente).
    await call('cidada', 'PUT', `/me/organizations/${associacao.slug}/follow`, {
      consentData: true,
    });
    expect(
      (await call('cidada', 'DELETE', `/me/organizations/${associacao.slug}/follow`)).status,
    ).toBe(204);
    expect(
      (await call('cidada', 'DELETE', `/me/organizations/${associacao.slug}/follow`)).status,
    ).toBe(204);
    expect(
      await db.consent.count({
        where: { userId: cidada, organizationId: associacao.id, revokedAt: null },
      }),
    ).toBe(0);
    // Sem consentimento: 400.
    expect(
      (await call('cidada', 'PUT', `/me/organizations/${associacao.slug}/follow`, {})).status,
    ).toBe(400);
  });

  it('filiação num partido: pede a declaração (art. 13.º); a direção vê e aprova; avisa com o nome', async () => {
    const semDeclaracao = await call(
      'cidada',
      'POST',
      `/me/organizations/${partidoA.slug}/filiation`,
      {
        ...filiation,
        partyDeclaration: undefined,
      },
    );
    expect(semDeclaracao.status).toBe(400);
    expect(semDeclaracao.body.error.details).toEqual([
      { path: 'body.partyDeclaration', issue: 'required' },
    ]);

    const pedido = await call(
      'cidada',
      'POST',
      `/me/organizations/${partidoA.slug}/filiation`,
      filiation,
    );
    expect(pedido.status).toBe(201);
    expect(pedido.body).toMatchObject({ kind: 'member', status: 'pending' });
    const row = await db.organizationMember.findUniqueOrThrow({
      where: { organizationId_userId: { organizationId: partidoA.id, userId: cidada } },
      select: { partyDeclarationAt: true },
    });
    expect(row.partyDeclarationAt).not.toBeNull();

    // A direção do partido A vê o pedido; a do B, a plataforma e quem não tem o segundo fator não.
    const list = await call('direcao-a', 'GET', `/console/organizations/${partidoA.slug}/members`);
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([
      expect.objectContaining({ userId: cidada, kind: 'member', status: 'pending' }),
    ]);
    expect(list.body.data[0].partyDeclarationAt).not.toBeNull();
    expect(
      (await call('direcao-b', 'GET', `/console/organizations/${partidoA.slug}/members`)).status,
    ).toBe(404);
    expect(
      (await call('plataforma', 'GET', `/console/organizations/${partidoA.slug}/members`)).status,
    ).toBe(404);
    expect(
      (await call('direcao-a-aal1', 'GET', `/console/organizations/${partidoA.slug}/members`)).body
        .error.code,
    ).toBe('MFA_REQUIRED');

    const decide = (who: string, body: object) =>
      call(who, 'POST', `/console/organizations/${partidoA.slug}/members/${cidada}/decision`, body);
    expect((await decide('direcao-b', { decision: 'approve' })).status).toBe(404);
    const ok = await decide('direcao-a', { decision: 'approve' });
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('approved');
    expect(sent.at(-1)).toEqual({
      userId: cidada,
      type: 'membership.approved',
      data: { organizationSlug: partidoA.slug, organizationName: expect.stringContaining('Alfa') },
    });
    expect((await decide('direcao-a', { decision: 'reject' })).status).toBe(409);
    // Ninguém decide o próprio pedido.
    expect(
      (
        await call(
          'direcao-a',
          'POST',
          `/console/organizations/${partidoA.slug}/members/${direcaoA}/decision`,
          {
            decision: 'approve',
          },
        )
      ).status,
    ).toBe(403);
  });

  it('uma só filiação partidária: noutro partido, 409 sem dizer onde; simpatizante continua a poder', async () => {
    // A cidadã segue o partido B (simpatizante): pedir lá a filiação é recusado.
    const outro = await call(
      'cidada',
      'POST',
      `/me/organizations/${partidoB.slug}/filiation`,
      filiation,
    );
    expect(outro.status).toBe(409);
    expect(outro.body.error.details).toEqual([{ path: 'link', issue: 'party_member_elsewhere' }]);
    expect(JSON.stringify(outro.body)).not.toContain(partidoA.slug);
    // Continua simpatizante do B.
    expect(
      (await call('cidada', 'GET', `/me/organizations/${partidoB.slug}/link`)).body.link,
    ).toMatchObject({
      kind: 'supporter',
      status: 'approved',
    });
    // Numa associação, sem limite e sem declaração.
    const assoc = await call('cidada', 'POST', `/me/organizations/${associacao.slug}/filiation`, {
      ...filiation,
      partyDeclaration: undefined,
    });
    expect(assoc.status).toBe(201);
  });

  it('sair do partido liberta a filiação; a direção não vê quem segue outros partidos', async () => {
    expect(
      (await call('cidada', 'DELETE', `/me/organizations/${partidoA.slug}/filiation`)).status,
    ).toBe(204);
    expect(
      (await call('cidada', 'GET', `/me/organizations/${partidoA.slug}/link`)).body.link.status,
    ).toBe('cancelled');
    expect(
      await db.consent.count({
        where: { userId: cidada, organizationId: partidoA.id, revokedAt: null },
      }),
    ).toBe(0);
    // A direção do A nunca vê a ligação da cidadã ao partido B.
    const supporters = await call(
      'direcao-a',
      'GET',
      `/console/organizations/${partidoA.slug}/members?kind=supporter&status=approved`,
    );
    expect(supporters.body.data).toEqual([]);
    // Agora a filiação no B já é possível (o simpatizante passa a pedido de filiação).
    const b = await call(
      'cidada',
      'POST',
      `/me/organizations/${partidoB.slug}/filiation`,
      filiation,
    );
    expect(b.status).toBe(201);
    expect(b.body).toMatchObject({ kind: 'member', status: 'pending' });
  });

  it('organização por verificar ou que não existe: 404', async () => {
    expect(
      (await call('cidada', 'PUT', '/me/organizations/nao-existe/follow', { consentData: true }))
        .status,
    ).toBe(404);
    expect((await call(null, 'GET', `/me/organizations/${partidoA.slug}/link`)).status).toBe(401);
  });
});
