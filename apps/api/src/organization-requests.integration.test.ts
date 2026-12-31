/**
 * Pedido e verificação das organizações (ADR-019, entrega 3B.4a) contra a BD real
 * (desenvolvimento): quem pede envia o comprovativo e fica na direção; a equipa da
 * plataforma revê sem ver pessoas; cada decisão fica na auditoria e chega à direção.
 * Tudo o que o teste cria é DEMO e apagado (a auditoria é só de acrescento e fica).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Principal, RoleGrant } from '@republica/auth';
import { createPrismaClient, type Database } from '@republica/database';
import { FIRST_ORGANIZATION_ID } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import type { AuthService } from './auth/service.ts';
import { ApiHttpError } from './lib/errors.ts';
import type { Notifier, NotifyEvent } from './notifications/notifier.ts';
import { createMemoryFileStore } from './storage/file-store.ts';
import { buildTestApp } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

const PDF = new TextEncoder().encode('%PDF-1.7\n[DEMO] comprovativo de teste\n%%EOF');

describe.skipIf(!databaseUrl)('Pedido e verificação das organizações (integração)', () => {
  let db: Database;
  let app: App;
  const run = Date.now().toString(36);
  const carla = randomUUID(); // pede a organização
  const bruno = randomUUID(); // pede demasiadas
  const eva = randomUUID(); // pedido que é recusado
  const dario = randomUUID(); // equipa da plataforma (ADMIN)
  const users = [carla, bruno, eva, dario];
  const principals = new Map<string, Principal>();
  const files = createMemoryFileStore();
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

  /** Pede a ligação de envio e "envia" o ficheiro (o storage em memória guarda-o). */
  async function upload(who: string, body: Uint8Array = PDF) {
    const ticket = await call(who, 'POST', '/me/organization-requests/proof', {
      sizeBytes: body.length,
    });
    expect(ticket.status).toBe(200);
    const key = decodeURIComponent(new URL(ticket.body.url).pathname.replace('/upload/', ''));
    await files.put(key, body, 'application/pdf');
    return ticket.body.uploadId as string;
  }

  const request = (name: string, proofUploadId: string, extra: object = {}) => ({
    kind: 'party',
    name: `[DEMO] ${name} ${run}`,
    contactEmail: `geral-${run}@demo.republica.cv`,
    registrationRef: '[DEMO] Acórdão do Tribunal Constitucional, B.O. I Série',
    proofUploadId,
    declaration: true,
    ...extra,
  });

  const orgId = async (slug: string) =>
    (await db.organization.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [carla, '[DEMO] Carla (teste dos pedidos)'],
      [bruno, '[DEMO] Bruno (teste dos pedidos)'],
      [eva, '[DEMO] Eva (teste dos pedidos)'],
      [dario, '[DEMO] Dário (teste dos pedidos)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    as('carla', carla);
    as('bruno', bruno);
    as('eva', eva);
    as('dario', dario, [{ role: 'ADMIN' }]);
    as('dario-aal1', dario, [{ role: 'ADMIN' }], 'aal1');
    app = await buildTestApp({ db, auth: fakeAuth, fileStore: files, notifier });
  });

  afterAll(async () => {
    await db.userRole.deleteMany({ where: { userId: { in: users } } });
    await db.organization.deleteMany({ where: { requestedById: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
    await db.$disconnect();
  });

  let slug = '';

  it('qualquer conta pede: comprovativo verificado, fica na direção e o pedido por verificar', async () => {
    const res = await call('carla', 'POST', '/me/organization-requests', {
      ...request('Partido do pedido', await upload('carla')),
      acronym: 'PDP',
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('requested');
    slug = res.body.slug;
    expect(slug).toMatch(/^demo-partido-do-pedido-/);

    const id = await orgId(slug);
    const grant = await db.userRole.findFirst({
      where: { userId: carla, scopeOrganizationId: id, roleKey: 'ORG_ADMIN', revokedAt: null },
    });
    expect(grant).not.toBeNull();
    const row = await db.organization.findUniqueOrThrow({
      where: { id },
      select: { isDemo: true, requestedById: true, registrationProofKey: true },
    });
    expect(row).toMatchObject({ isDemo: true, requestedById: carla });
    expect(row.registrationProofKey).toContain(carla);

    // No painel das organizações: vê o pedido, mas ainda não muda nada.
    as('carla-direcao', carla, [{ role: 'ORG_ADMIN', scopeOrganizationId: id }]);
    const own = await call('carla-direcao', 'GET', `/console/organizations/${slug}`);
    expect(own.body).toMatchObject({ status: 'requested', statusReason: null });
    const edit = await call('carla-direcao', 'PATCH', `/console/organizations/${slug}`, {
      acronym: 'X',
    });
    expect(edit.status).toBe(409);
  });

  it('o comprovativo é obrigatório e tem de ser um PDF; os slugs reservados ficam livres', async () => {
    const missing = await call(
      'carla',
      'POST',
      '/me/organization-requests',
      request('Sem', randomUUID()),
    );
    expect(missing.status).toBe(400);
    expect(missing.body.error.details).toEqual([
      { path: 'body.proofUploadId', issue: 'upload_missing' },
    ]);

    const text = new TextEncoder().encode('isto não é um PDF');
    const notPdf = await call('carla', 'POST', '/me/organization-requests', {
      ...request('Texto', await upload('carla', text)),
    });
    expect(notPdf.status).toBe(400);
    expect(notPdf.body.error.details[0].issue).toBe('not_pdf');

    const undeclared = await call('carla', 'POST', '/me/organization-requests', {
      ...request('Sem declaração', randomUUID()),
      declaration: false,
    });
    expect(undeclared.status).toBe(400);

    // O mesmo comprovativo não serve dois pedidos.
    const proof = await upload('eva');
    expect(
      (await call('eva', 'POST', '/me/organization-requests', request('Primeiro', proof))).status,
    ).toBe(201);
    const twice = await call('eva', 'POST', '/me/organization-requests', request('Segundo', proof));
    expect(twice.status).toBe(400);

    // "Entrar" é uma página do painel: o slug passa a ser outro.
    const reserved = await call('bruno', 'POST', '/me/organization-requests', {
      ...request('x', await upload('bruno')),
      name: 'Entrar',
    });
    expect(reserved.status).toBe(201);
    expect(reserved.body.slug).not.toBe('entrar');
  });

  it(`no máximo 3 pedidos por verificar ao mesmo tempo, por pessoa`, async () => {
    // O Bruno já tem um (o «Entrar»).
    for (const n of [2, 3]) {
      const res = await call('bruno', 'POST', '/me/organization-requests', {
        ...request(`Bruno ${n}`, await upload('bruno')),
      });
      expect(res.status).toBe(201);
    }
    const fourth = await call('bruno', 'POST', '/me/organization-requests', {
      ...request('Bruno 4', await upload('bruno')),
    });
    expect(fourth.status).toBe(409);
    expect(fourth.body.error.details).toEqual([{ path: 'request', issue: 'too_many_open' }]);
  });

  it('a equipa da plataforma revê sem ver pessoas; abrir o comprovativo fica na auditoria', async () => {
    expect((await call('carla', 'GET', '/admin/organizations')).status).toBe(403);
    expect((await call('dario-aal1', 'GET', '/admin/organizations')).status).toBe(403);

    const list = await call('dario', 'GET', '/admin/organizations?status=requested');
    expect(list.status).toBe(200);
    const item = list.body.data.find((o: { slug: string }) => o.slug === slug);
    expect(item).toMatchObject({ status: 'requested', hasProof: true, acronym: 'PDP' });
    expect(Object.keys(item).sort()).toEqual(
      [
        'acronym',
        'accentColor',
        'contactEmail',
        'description',
        'hasProof',
        'isDemo',
        'kind',
        'name',
        'plan',
        'protected',
        'registrationRef',
        'requestedAt',
        'slug',
        'status',
        'statusChangedAt',
        'statusReason',
        'verifiedAt',
        'website',
        // A versão do símbolo (3B.5d), nunca a chave do storage.
        'symbolVersion',
      ].sort(),
    );

    const proof = await call('dario', 'GET', `/admin/organizations/${slug}/proof`);
    expect(proof.status).toBe(200);
    expect(proof.body.url).toContain('comprovativo.pdf');
    const log = await db.auditLog.findFirst({
      where: { actorId: dario, action: 'organization.proof.view', entityId: await orgId(slug) },
    });
    expect(log).not.toBeNull();
  });

  it('verificar ativa a base e avisa a direção; depois suspender, reativar e arquivar', async () => {
    const verify = await call('dario', 'POST', `/admin/organizations/${slug}/decision`, {
      action: 'verify',
    });
    expect(verify.status).toBe(200);
    expect(verify.body.status).toBe('verified');
    expect(verify.body.verifiedAt).not.toBeNull();
    expect(sent).toContainEqual({
      userId: carla,
      type: 'organization.verified',
      data: {
        organizationSlug: slug,
        organizationName: expect.stringContaining('Partido do pedido'),
      },
    });
    // A base está ativa: a direção já muda o perfil.
    expect(
      (await call('carla-direcao', 'PATCH', `/console/organizations/${slug}`, { acronym: 'PP' }))
        .status,
    ).toBe(200);

    // Verificar duas vezes não é uma transição válida.
    const again = await call('dario', 'POST', `/admin/organizations/${slug}/decision`, {
      action: 'verify',
    });
    expect(again.status).toBe(409);

    const noReason = await call('dario', 'POST', `/admin/organizations/${slug}/decision`, {
      action: 'suspend',
    });
    expect(noReason.status).toBe(400);
    const suspend = await call('dario', 'POST', `/admin/organizations/${slug}/decision`, {
      action: 'suspend',
      reason: '[DEMO] Comprovativo por confirmar',
    });
    expect(suspend.body).toMatchObject({
      status: 'suspended',
      statusReason: '[DEMO] Comprovativo por confirmar',
    });
    const seen = await call('carla-direcao', 'GET', `/console/organizations/${slug}`);
    expect(seen.body.statusReason).toBe('[DEMO] Comprovativo por confirmar');
    expect(sent.at(-1)).toMatchObject({
      type: 'organization.suspended',
      data: { note: '[DEMO] Comprovativo por confirmar' },
    });

    expect(
      (
        await call('dario', 'POST', `/admin/organizations/${slug}/decision`, {
          action: 'reactivate',
        })
      ).body.status,
    ).toBe('verified');
    const archived = await call('dario', 'POST', `/admin/organizations/${slug}/decision`, {
      action: 'archive',
      reason: '[DEMO] A pedido da direção',
    });
    expect(archived.body.status).toBe('archived');

    const audit = await db.auditLog.findMany({
      where: { entityType: 'organization', entityId: await orgId(slug), actorId: dario },
      select: { action: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        'organization.verify',
        'organization.suspend',
        'organization.reactivate',
        'organization.archive',
      ]),
    );
  });

  it('recusar pede o motivo e a organização vê-o; a organização n.º 1 não muda de estado', async () => {
    const pending = await db.organization.findFirstOrThrow({
      where: { requestedById: eva, status: 'requested' },
      select: { slug: true },
    });
    const reject = await call('dario', 'POST', `/admin/organizations/${pending.slug}/decision`, {
      action: 'reject',
      reason: '[DEMO] O comprovativo não corresponde à organização',
    });
    expect(reject.body).toMatchObject({ status: 'rejected' });
    expect(sent.at(-1)).toMatchObject({ userId: eva, type: 'organization.rejected' });
    const verifyRejected = await call(
      'dario',
      'POST',
      `/admin/organizations/${pending.slug}/decision`,
      { action: 'verify' },
    );
    expect(verifyRejected.status).toBe(409);

    const first = await db.organization.findUniqueOrThrow({
      where: { id: FIRST_ORGANIZATION_ID },
      select: { slug: true },
    });
    const protectedOrg = await call(
      'dario',
      'POST',
      `/admin/organizations/${first.slug}/decision`,
      { action: 'suspend', reason: 'x' },
    );
    expect(protectedOrg.status).toBe(409);
    expect(protectedOrg.body.error.details).toEqual([{ path: 'organization', issue: 'protected' }]);
  });
});
