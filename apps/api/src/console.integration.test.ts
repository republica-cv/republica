/**
 * Painel das organizações (ADR-019, entrega 3B.3a) contra a BD real (desenvolvimento): a
 * direção gere o perfil e a equipa da sua organização, e só dela. Quem não tem papel na
 * organização (incluindo a equipa da plataforma) recebe 404; sem o segundo fator, o papel
 * não conta. Tudo o que o teste cria é DEMO e apagado.
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal, RoleGrant } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AccountProvider } from './auth/accounts.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import { createMemoryFileStore } from './storage/file-store.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Painel das organizações (integração)', () => {
  let db: Database;
  let app: App;
  const run = Date.now().toString(36);
  const ana = randomUUID(); // direção do partido
  const bruno = randomUUID(); // direção da associação
  const carla = randomUUID(); // conta comum, entra na equipa
  const dario = randomUUID(); // equipa da plataforma (ADMIN)
  const orgIds: string[] = [];
  const principals = new Map<string, Principal>();
  const emails = new Map<string, { userId: string; confirmed: boolean }>();
  const files = createMemoryFileStore();

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };
  const fakeAccounts = {
    async findByEmail(email: string) {
      return emails.get(email.toLowerCase()) ?? null;
    },
  } as AccountProvider;

  async function call(who: string | null, method: string, url: string, payload?: object) {
    const res = await app.inject({
      method: method as 'GET',
      url: `/api/v1${url}`,
      ...(who && { headers: { authorization: `Bearer ${who}` } }),
      ...(payload && { payload }),
    });
    return { status: res.statusCode, body: res.body ? res.json() : null };
  }

  function as(key: string, userId: string, roles: RoleGrant[], aal: 'aal1' | 'aal2' = 'aal2') {
    principals.set(key, {
      userId,
      sessionId: '00000000-0000-4000-8000-000000000000',
      aal,
      roles: [{ role: 'USER' }, ...roles],
    });
  }

  async function org(kind: 'party' | 'association', name: string) {
    const row = await db.organization.create({
      data: {
        slug: `demo-consola-${kind}-${run}`,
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

  let partido = { id: '', slug: '' };
  let associacao = { id: '', slug: '' };

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [ana, '[DEMO] Ana (teste do painel)'],
      [bruno, '[DEMO] Bruno (teste do painel)'],
      [carla, '[DEMO] Carla (teste do painel)'],
      [dario, '[DEMO] Dário (teste do painel)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    partido = await org('party', 'Partido do painel');
    associacao = await org('association', 'Associação do painel');
    // A equipa vem da BD (lista, última direção); o principal do teste espelha-a.
    await db.userRole.createMany({
      data: [
        { userId: ana, roleKey: 'ORG_ADMIN', scopeOrganizationId: partido.id },
        { userId: bruno, roleKey: 'ORG_ADMIN', scopeOrganizationId: associacao.id },
      ],
    });
    as('ana', ana, [{ role: 'ORG_ADMIN', scopeOrganizationId: partido.id }]);
    as('ana-aal1', ana, [{ role: 'ORG_ADMIN', scopeOrganizationId: partido.id }], 'aal1');
    as('bruno', bruno, [{ role: 'ORG_ADMIN', scopeOrganizationId: associacao.id }]);
    as('carla', carla, []);
    as('dario', dario, [{ role: 'ADMIN' }]);
    emails.set(`carla-${run}@demo.republica.cv`, { userId: carla, confirmed: true });
    emails.set(`por-confirmar-${run}@demo.republica.cv`, { userId: dario, confirmed: false });
    app = await buildTestApp({ db, auth: fakeAuth, accounts: fakeAccounts, fileStore: files });
  });

  afterAll(async () => {
    const users = [ana, bruno, carla, dario];
    // A auditoria é só de acrescento: fica (sem a pessoa, que se apaga).
    await db.userRole.deleteMany({ where: { userId: { in: users } } });
    await db.organization.deleteMany({ where: { id: { in: orgIds } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
    await db.$disconnect();
  });

  it('cada pessoa só vê as organizações onde tem papel, com os papéis dela', async () => {
    const mine = await call('ana', 'GET', '/console/organizations');
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0]).toMatchObject({
      slug: partido.slug,
      kind: 'party',
      status: 'verified',
      roles: ['ORG_ADMIN'],
    });
    expect(mine.body.data[0].permissions).toContain('organization:manage');
    expect(mine.body.data[0]).not.toHaveProperty('id');

    expect((await call('carla', 'GET', '/console/organizations')).body.data).toEqual([]);
    // A equipa da plataforma não tem acesso às organizações (ADR-019).
    expect((await call('dario', 'GET', '/console/organizations')).body.data).toEqual([]);
    expect((await call(null, 'GET', '/console/organizations')).status).toBe(401);
  });

  it('a organização dos outros dá 404; sem o segundo fator, MFA_REQUIRED', async () => {
    expect((await call('ana', 'GET', `/console/organizations/${partido.slug}`)).status).toBe(200);
    for (const who of ['bruno', 'carla', 'dario']) {
      const res = await call(who, 'GET', `/console/organizations/${partido.slug}`);
      expect(res.status, who).toBe(404);
    }
    const aal1 = await call('ana-aal1', 'GET', `/console/organizations/${partido.slug}`);
    expect(aal1.status).toBe(403);
    expect(aal1.body.error.code).toBe('MFA_REQUIRED');
    expect((await call('ana', 'GET', '/console/organizations/nao-existe')).status).toBe(404);
  });

  it('a direção muda o perfil (com auditoria); campos vazios limpam o valor', async () => {
    const res = await call('ana', 'PATCH', `/console/organizations/${partido.slug}`, {
      acronym: 'PDP',
      accentColor: '#0b1b33',
      website: 'https://exemplo.cv',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ acronym: 'PDP', accentColor: '#0B1B33' });

    const cleared = await call('ana', 'PATCH', `/console/organizations/${partido.slug}`, {
      website: '',
    });
    expect(cleared.body).toMatchObject({ acronym: 'PDP', website: null });

    const log = await db.auditLog.findFirst({
      where: { actorId: ana, action: 'organization.profile', entityId: partido.id },
      select: { id: true },
    });
    expect(log).not.toBeNull();

    const bad = await call('ana', 'PATCH', `/console/organizations/${partido.slug}`, {
      accentColor: 'azul',
    });
    expect(bad.status).toBe(400);
    // Outra organização: nem sabe que existe.
    const other = await call('bruno', 'PATCH', `/console/organizations/${partido.slug}`, {
      acronym: 'X',
    });
    expect(other.status).toBe(404);
  });

  it('a equipa: entra quem tem conta confirmada; a última direção nunca sai', async () => {
    const base = `/console/organizations/${partido.slug}/team`;
    const added = await call('ana', 'POST', base, {
      email: `Carla-${run}@demo.republica.cv`,
      role: 'EDITOR',
    });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ userId: carla, role: 'EDITOR' });

    const again = await call('ana', 'POST', base, {
      email: `carla-${run}@demo.republica.cv`,
      role: 'EDITOR',
    });
    expect(again.status).toBe(409);
    for (const email of [
      `ninguem-${run}@demo.republica.cv`,
      `por-confirmar-${run}@demo.republica.cv`,
    ]) {
      const res = await call('ana', 'POST', base, { email, role: 'EDITOR' });
      expect(res.status, email).toBe(400);
      expect(res.body.error.details).toEqual([{ path: 'body.email', issue: 'no_account' }]);
    }
    // Só os papéis das organizações; nunca os da plataforma.
    expect(
      (await call('ana', 'POST', base, { email: `carla-${run}@demo.republica.cv`, role: 'ADMIN' }))
        .status,
    ).toBe(400);

    const team = await call('ana', 'GET', base);
    expect(team.body.data.map((m: { userId: string; role: string }) => [m.userId, m.role])).toEqual(
      expect.arrayContaining([
        [ana, 'ORG_ADMIN'],
        [carla, 'EDITOR'],
      ]),
    );
    // O papel novo é da organização, não da plataforma.
    const grant = await db.userRole.findUniqueOrThrow({
      where: { id: added.body.grantId },
      select: { scopeOrganizationId: true },
    });
    expect(grant.scopeOrganizationId).toBe(partido.id);

    const own = team.body.data.find((m: { userId: string }) => m.userId === ana);
    const last = await call('ana', 'DELETE', `${base}/${own.grantId}`);
    expect(last.status).toBe(409);
    expect(last.body.error.details).toEqual([{ path: 'grant', issue: 'last_admin' }]);

    expect((await call('ana', 'DELETE', `${base}/${added.body.grantId}`)).status).toBe(204);
    expect((await call('ana', 'DELETE', `${base}/${added.body.grantId}`)).status).toBe(404);
    // A equipa de outra organização não mexe nesta.
    expect((await call('bruno', 'GET', base)).status).toBe(404);
  });

  it('a coordenação leva o território e só trata das propostas dele (3B.8c-4)', async () => {
    const base = `/console/organizations/${partido.slug}/team`;
    const email = `carla-${run}@demo.republica.cv`;
    // Cada coordenação com o seu território (e só esse); os outros papéis, sem nenhum.
    const missing = await call('ana', 'POST', base, { email, role: 'LOCAL_COORDINATOR' });
    expect(missing.status).toBe(400);
    expect(
      (await call('ana', 'POST', base, { email, role: 'REGIONAL_ADMIN', municipality: 'praia' }))
        .status,
    ).toBe(400);
    expect(
      (await call('ana', 'POST', base, { email, role: 'EDITOR', municipality: 'praia' })).status,
    ).toBe(400);
    const unknown = await call('ana', 'POST', base, {
      email,
      role: 'LOCAL_COORDINATOR',
      municipality: 'nao-existe',
    });
    expect(unknown.body.error.details).toEqual([{ path: 'body.municipality', issue: 'invalid' }]);

    const added = await call('ana', 'POST', base, {
      email,
      role: 'LOCAL_COORDINATOR',
      municipality: 'praia',
    });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({
      role: 'LOCAL_COORDINATOR',
      municipality: { slug: 'praia' },
      region: null,
    });
    // Outro concelho é outro papel; o mesmo concelho, repetido.
    expect(
      (await call('ana', 'POST', base, { email, role: 'LOCAL_COORDINATOR', municipality: 'praia' }))
        .status,
    ).toBe(409);
    const island = await call('ana', 'POST', base, {
      email,
      role: 'REGIONAL_ADMIN',
      region: 'santiago',
    });
    expect(island.body).toMatchObject({ region: { slug: 'santiago' }, municipality: null });

    // Na organização, a coordenação só tem as propostas (com o segundo fator).
    const praia = (await db.municipality.findUniqueOrThrow({ where: { slug: 'praia' } })).id;
    as('carla-coord', carla, [
      { role: 'LOCAL_COORDINATOR', scopeMunicipalityId: praia, scopeOrganizationId: partido.id },
    ]);
    const seen = await call('carla-coord', 'GET', `/console/organizations/${partido.slug}`);
    expect(seen.body.roles).toEqual(['LOCAL_COORDINATOR']);
    expect(seen.body.permissions).toContain('proposal:create');
    expect(seen.body.permissions).not.toContain('member:manage');
    expect(
      (await call('carla-coord', 'GET', `/console/organizations/${partido.slug}/members`)).status,
    ).toBe(403);
    for (const id of [added.body.grantId, island.body.grantId]) {
      expect((await call('ana', 'DELETE', `${base}/${id}`)).status).toBe(204);
    }
  });

  it('o símbolo: a direção carrega e retira; o público vê-o em cache (3B.5d)', async () => {
    const base = `/console/organizations/${partido.slug}/symbol`;
    const PNG = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    /** Pedido multipart com um único ficheiro (como o painel envia). */
    const upload = async (who: string, content: Buffer, name = 'simbolo.png') => {
      const boundary = `----republica${Date.now()}`;
      const res = await app.inject({
        method: 'POST',
        url: `/api/v1${base}`,
        headers: {
          authorization: `Bearer ${who}`,
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload: Buffer.concat([
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: image/png\r\n\r\n`,
          ),
          content,
          Buffer.from(`\r\n--${boundary}--\r\n`),
        ]),
      });
      return { status: res.statusCode, body: res.json() };
    };

    expect((await call(null, 'GET', `/organizations/${partido.slug}/symbol`)).status).toBe(404);
    // O tipo vê-se pelo conteúdo; o tamanho tem limite; só a direção.
    expect(
      (await upload('ana', Buffer.from('<svg onload="x"/>'), 'x.png')).body.error.details,
    ).toEqual([{ path: 'file', issue: 'not_image' }]);
    expect(
      (await upload('ana', Buffer.concat([PNG, Buffer.alloc(600 * 1024)]))).body.error.details,
    ).toEqual([{ path: 'file', issue: 'too_large' }]);
    expect((await upload('bruno', PNG)).status).toBe(404);

    const saved = await upload('ana', PNG);
    expect(saved.status).toBe(200);
    const version = saved.body.symbolVersion as string;
    expect(version).toMatch(/^[0-9a-f-]{36}$/);
    const row = await db.organization.findUniqueOrThrow({
      where: { id: partido.id },
      select: { symbolKey: true },
    });
    expect(files.files.get(row.symbolKey ?? '')?.contentType).toBe('image/png');

    // Público (só as verificadas): a imagem, em cache para sempre com a versão certa.
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/${partido.slug}/symbol?v=${version}`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.rawPayload.equals(PNG)).toBe(true);
    expect((await call(null, 'GET', `/organizations/${partido.slug}`)).body.symbolVersion).toBe(
      version,
    );

    // Trocar: outra versão, e o antigo sai do storage.
    const again = await upload('ana', PNG);
    expect(again.body.symbolVersion).not.toBe(version);
    expect(files.files.has(row.symbolKey ?? '')).toBe(false);

    const removed = await call('ana', 'DELETE', base);
    expect(removed.body.symbolVersion).toBeNull();
    expect((await call(null, 'GET', `/organizations/${partido.slug}/symbol`)).status).toBe(404);
    const audit = await db.auditLog.count({
      where: { entityId: partido.id, action: 'organization.symbol' },
    });
    expect(audit).toBe(3);
  });

  it('uma organização suspensa fica só de leitura', async () => {
    await db.organization.update({ where: { id: associacao.id }, data: { status: 'suspended' } });
    const read = await call('bruno', 'GET', `/console/organizations/${associacao.slug}`);
    expect(read.body.status).toBe('suspended');
    const write = await call('bruno', 'PATCH', `/console/organizations/${associacao.slug}`, {
      acronym: 'AP',
    });
    expect(write.status).toBe(409);
    expect(write.body.error.details).toEqual([{ path: 'organization', issue: 'suspended' }]);
  });
});
