/**
 * Organizações (ADR-019, entregas 3B.1 e 3B.5a) contra a BD real (desenvolvimento): o
 * Movimento Libertário como organização n.º 1, a lista pública só com as verificadas e por
 * ordem alfabética,
 * as minhas organizações só para mim, e as regras da BD (uma só filiação partidária
 * ativa, simpatizante à parte, tipo imutável). Tudo o que o teste cria é DEMO e apagado.
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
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

describe.skipIf(!databaseUrl)('Organizações (integração)', () => {
  let db: Database;
  let app: App;
  const run = Date.now().toString(36);
  const ana = randomUUID();
  const bruno = randomUUID();
  const orgIds: string[] = [];
  const principals = new Map<string, Principal>();

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(who: string | null, url: string) {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1${url}`,
      ...(who && { headers: { authorization: `Bearer ${who}` } }),
    });
    return { status: res.statusCode, body: res.json() };
  }

  async function org(
    kind: 'party' | 'association',
    name: string,
    status: 'verified' | 'requested' = 'verified',
  ) {
    const row = await db.organization.create({
      data: {
        slug: `demo-${kind}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}-${run}`,
        kind,
        name: `[DEMO] ${name} ${run}`,
        status,
        ...(status === 'verified' && { verifiedAt: new Date() }),
        isDemo: true,
      },
      select: { id: true, slug: true },
    });
    orgIds.push(row.id);
    return row;
  }

  let municipalityId = '';
  const member = (organizationId: string, userId: string, kind: 'member' | 'supporter') =>
    db.organizationMember.create({
      data: {
        organizationId,
        userId,
        kind,
        isDemo: true,
        // Os filiados levam o território e (nos partidos, obrigatório na BD) a declaração.
        ...(kind === 'member' && { municipalityId, partyDeclarationAt: new Date() }),
      },
    });

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [ana, '[DEMO] Ana (teste das organizações)'],
      [bruno, '[DEMO] Bruno (teste das organizações)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    const s = { sessionId: '00000000-0000-4000-8000-000000000000', aal: 'aal1' as const };
    principals.set('ana', { ...s, userId: ana, roles: [{ role: 'USER' }] });
    principals.set('bruno', { ...s, userId: bruno, roles: [{ role: 'USER' }] });
    municipalityId = (await db.municipality.findFirstOrThrow({ select: { id: true } })).id;
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.organization.deleteMany({ where: { id: { in: orgIds } } });
    await db.user.deleteMany({ where: { id: { in: [ana, bruno] } } });
    await app.close();
    await db.$disconnect();
  });

  it('o Movimento Libertário é a organização n.º 1 e o conteúdo atual é dele', async () => {
    const first = await db.organization.findUniqueOrThrow({
      where: { id: FIRST_ORGANIZATION_ID },
      select: { slug: true, name: true, kind: true, status: true },
    });
    expect(first).toEqual({
      slug: 'libertario',
      name: 'Movimento Libertário',
      kind: 'association',
      status: 'verified',
    });
    // Sem indicar a organização, um evento novo fica no movimento (rotas atuais).
    const others = await db.event.count({
      where: { organizationId: { not: FIRST_ORGANIZATION_ID } },
    });
    expect(others).toBe(0);
  });

  it('o público só vê as verificadas, por ordem alfabética; pedidos dão 404', async () => {
    const zeta = await org('party', 'Zeta');
    const alfa = await org('association', 'Alfa');
    const pedido = await org('party', 'Pedido', 'requested');

    const list = await call(null, '/organizations');
    expect(list.status).toBe(200);
    const slugs = list.body.data.map((o: { slug: string }) => o.slug);
    expect(slugs).toContain('libertario');
    expect(slugs).not.toContain(pedido.slug);
    expect(slugs.indexOf(alfa.slug)).toBeLessThan(slugs.indexOf(zeta.slug));
    // Nunca o comprovativo, quem verificou nem pessoas.
    expect(Object.keys(list.body.data[0]).sort()).toEqual(
      [
        'acronym',
        'accentColor',
        'contactEmail',
        'description',
        'isDemo',
        'kind',
        'name',
        'slug',
        'website',
        // A versão do símbolo (3B.5d), nunca a chave do storage.
        'symbolVersion',
      ].sort(),
    );

    const parties = await call(null, '/organizations?kind=party');
    expect(parties.body.data.every((o: { kind: string }) => o.kind === 'party')).toBe(true);
    const page = await call(null, `/organizations/${zeta.slug}`);
    // Todas têm o conteúdo (3B.8c), a agenda (3B.8), a transparência (3B.9b), sondagens,
    // consultas (3B.7) e adesão (3B.6), como a n.º 1.
    const all = [
      'proposals',
      'news',
      'documents',
      'agenda',
      'transparency',
      'polls',
      'consultations',
      'membership',
    ];
    expect(page.body).toMatchObject({ slug: zeta.slug, sections: all });
    expect((await call(null, '/organizations/libertario')).body.sections).toEqual([
      'proposals',
      'news',
      'documents',
      'agenda',
      'transparency',
      'polls',
      'consultations',
      'membership',
    ]);
    expect((await call(null, `/organizations/${pedido.slug}`)).status).toBe(404);
  });

  it('uma só filiação partidária ativa; simpatizante e associações à parte', async () => {
    const partidoA = await org('party', 'Partido A');
    const partidoB = await org('party', 'Partido B');
    const associacao = await org('association', 'Associação');

    await member(partidoA.id, ana, 'member');
    // Segunda filiação partidária ativa: a BD recusa (art. 14.º da Lei n.º 102/V/99).
    await expect(member(partidoB.id, ana, 'member')).rejects.toMatchObject({ code: 'P2002' });
    // Simpatizante de outro partido e filiada numa associação: aceite.
    await member(partidoB.id, ana, 'supporter');
    await member(associacao.id, ana, 'member');
    // Quem sai de um partido (cancelado) já não conta para a filiação única.
    await member(partidoA.id, bruno, 'member');
    await db.organizationMember.update({
      where: { organizationId_userId: { organizationId: partidoA.id, userId: bruno } },
      data: { status: 'cancelled' },
    });
    await member(associacao.id, bruno, 'supporter');

    // O tipo vem sempre da organização e não muda.
    const row = await db.organizationMember.findUniqueOrThrow({
      where: { organizationId_userId: { organizationId: partidoA.id, userId: ana } },
      select: { orgKind: true },
    });
    expect(row.orgKind).toBe('party');
    await expect(
      db.organization.update({ where: { id: partidoA.id }, data: { kind: 'association' } }),
    ).rejects.toThrow();

    // As minhas organizações: só as minhas, sem revelar as dos outros.
    const mine = await call('ana', '/me/organizations');
    expect(mine.status).toBe(200);
    const ofAna = mine.body.data.map((d: { organization: { slug: string }; kind: string }) => [
      d.organization.slug,
      d.kind,
    ]);
    expect(ofAna).toEqual(
      expect.arrayContaining([
        [partidoA.slug, 'member'],
        [partidoB.slug, 'supporter'],
        [associacao.slug, 'member'],
      ]),
    );
    const ofBruno = (await call('bruno', '/me/organizations')).body.data.map(
      (d: { organization: { slug: string } }) => d.organization.slug,
    );
    expect(ofBruno).not.toContain(partidoA.slug);
    expect(ofBruno).toContain(associacao.slug);
    expect((await call(null, '/me/organizations')).status).toBe(401);
  });
});
