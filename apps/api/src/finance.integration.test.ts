/**
 * Transparência (entrega 3.2) contra a BD real (desenvolvimento): entradas lançadas por
 * uma pessoa da tesouraria e confirmadas por outra (quatro olhos, também na BD), sem
 * nomes de doadores nem de pessoas singulares, resumo do ano, CSV e anulação visível.
 * Cada dono com as suas contas (3B.9a): a plataforma e duas organizações DEMO, um partido
 * (com os avisos da lei) e uma associação (sem eles).
 * Usa o ano 2031 (só entradas deste teste); tudo é apagado no fim (a auditoria fica).
 */
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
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

describe.skipIf(!databaseUrl)('Transparência (integração)', () => {
  let db: Database;
  let app: App;
  const ana = randomUUID();
  const bruno = randomUUID();
  const membro = randomUUID();
  const carla = randomUUID();
  const diana = randomUUID();
  const run = randomUUID().slice(0, 8);
  const principals = new Map<string, Principal>();
  const entries: string[] = [];
  let party: { id: string; slug: string };
  let association: { id: string; slug: string };

  const fakeAuth: AuthService = {
    async authenticate(authorization) {
      const principal = principals.get((authorization ?? '').replace('Bearer ', ''));
      if (!principal) throw new ApiHttpError('UNAUTHORIZED');
      return principal;
    },
  };

  async function call(
    who: string | null,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) {
    const res = await app.inject({
      method,
      url: `/api/v1${url}`,
      ...(who && { headers: { authorization: `Bearer ${who}` } }),
      ...(payload && { payload }),
    });
    const json = res.headers['content-type']?.toString().includes('json');
    return { status: res.statusCode, headers: res.headers, body: json ? res.json() : res.body };
  }

  const expense = {
    kind: 'expense',
    category: 'services',
    date: '2031-03-15',
    amount: '1500.50',
    counterpartyKind: 'organization',
    counterpartyName: '[DEMO] Som & Luz, Lda.',
    description: '[DEMO] Aluguer de som para um encontro (teste).',
  };

  async function create(who: string, body: object) {
    const res = await call(who, 'POST', '/admin/finance/entries', body);
    expect(res.status).toBe(201);
    entries.push(res.body.id);
    return res.body as { id: string; status: string; canConfirm: boolean };
  }

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    for (const [id, name] of [
      [ana, '[DEMO] Ana (tesouraria, teste)'],
      [bruno, '[DEMO] Bruno (tesouraria, teste)'],
      [membro, '[DEMO] Membro (teste da transparência)'],
      [carla, '[DEMO] Carla (tesouraria de uma organização, teste)'],
      [diana, '[DEMO] Diana (direção de uma organização, teste)'],
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    principals.set('ana', { ...s, userId: ana, aal: 'aal2', roles: [{ role: 'FINANCE' }] });
    principals.set('bruno', { ...s, userId: bruno, aal: 'aal2', roles: [{ role: 'FINANCE' }] });
    principals.set('membro', { ...s, userId: membro, aal: 'aal1', roles: [{ role: 'MEMBER' }] });
    const organization = (kind: 'party' | 'association') =>
      db.organization.create({
        data: {
          slug: `demo-financas-${kind}-${run}`,
          kind,
          name: `[DEMO] Finanças ${kind} ${run}`,
          status: 'verified',
          verifiedAt: new Date(),
          isDemo: true,
        },
        select: { id: true, slug: true },
      });
    party = await organization('party');
    association = await organization('association');
    // A tesouraria e a direção do partido; a mesma tesoureira também na associação.
    const scoped = (userId: string, role: 'FINANCE' | 'ORG_ADMIN', organizationId: string) => ({
      ...s,
      userId,
      aal: 'aal2' as const,
      roles: [{ role, scopeOrganizationId: organizationId }],
    });
    principals.set('carla', scoped(carla, 'FINANCE', party.id));
    principals.set('diana', scoped(diana, 'ORG_ADMIN', party.id));
    principals.set('carla-associacao', scoped(carla, 'FINANCE', association.id));
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.financeEntry.deleteMany({ where: { id: { in: entries } } });
    await db.organization.deleteMany({ where: { id: { in: [party.id, association.id] } } });
    await db.user.deleteMany({ where: { id: { in: [ana, bruno, membro, carla, diana] } } });
    await app.close();
    await db.$disconnect();
  });

  it('só a tesouraria lança; doações e pessoas singulares nunca levam nome', async () => {
    expect((await call('membro', 'POST', '/admin/finance/entries', expense)).status).toBe(403);
    const named = await call('ana', 'POST', '/admin/finance/entries', {
      ...expense,
      counterpartyKind: 'person',
    });
    expect(named.status).toBe(400);
    const donor = await call('ana', 'POST', '/admin/finance/entries', {
      kind: 'donation',
      date: '2031-03-01',
      amount: '5000',
      counterpartyKind: 'person',
      counterpartyName: 'Alguém',
      description: '[DEMO] Doação (teste).',
    });
    expect(donor.status).toBe(400);
    const missing = await call('ana', 'POST', '/admin/finance/entries', {
      ...expense,
      document: 'documento-que-nao-existe',
    });
    expect(missing.body.error.details).toEqual([{ path: 'body.document', issue: 'invalid' }]);
  });

  it('quatro olhos: quem lança não confirma; outra pessoa publica', async () => {
    const entry = await create('ana', expense);
    expect(entry).toMatchObject({ status: 'pending', canConfirm: false });
    // Por confirmar: fora do público.
    const before = await call(null, 'GET', '/finance/entries?year=2031');
    expect(before.body.data.map((e: { id: string }) => e.id)).not.toContain(entry.id);

    const same = await call('ana', 'POST', `/admin/finance/entries/${entry.id}/confirm`);
    expect(same.status).toBe(409);
    expect(same.body.error.details).toEqual([{ path: 'entry', issue: 'same_person' }]);
    const other = await call('bruno', 'GET', `/admin/finance/entries/${entry.id}`);
    expect(other.body.canConfirm).toBe(true);
    const ok = await call('bruno', 'POST', `/admin/finance/entries/${entry.id}/confirm`);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({
      status: 'published',
      confirmedBy: { name: expect.any(String) },
    });

    // Publicada: já não se edita nem se apaga (anula-se).
    expect(
      (await call('ana', 'PATCH', `/admin/finance/entries/${entry.id}`, { amount: '1' })).status,
    ).toBe(409);
    expect((await call('ana', 'DELETE', `/admin/finance/entries/${entry.id}`)).status).toBe(409);

    // A BD recusa sozinha quem confirma o que preparou.
    await expect(
      db.financeEntry.update({ where: { id: entry.id }, data: { confirmedById: ana } }),
    ).rejects.toThrow();
  });

  it('editar passa a ter preparado quem editou; resumo, CSV e anulação visível', async () => {
    const donation = await create('ana', {
      kind: 'donation',
      date: '2031-04-02',
      amount: '2500',
      counterpartyKind: 'organization',
      description: '[DEMO] Doação de uma empresa (teste).',
    });
    // O Bruno corrige: agora é ele quem preparou e só a Ana pode confirmar.
    const edited = await call('bruno', 'PATCH', `/admin/finance/entries/${donation.id}`, {
      amount: '3000',
    });
    expect(edited.status).toBe(200);
    expect(
      (await call('bruno', 'POST', `/admin/finance/entries/${donation.id}/confirm`)).status,
    ).toBe(409);
    expect(
      (await call('ana', 'POST', `/admin/finance/entries/${donation.id}/confirm`)).status,
    ).toBe(200);

    const summary = await call(null, 'GET', '/finance/summary?year=2031');
    expect(summary.body).toMatchObject({
      year: 2031,
      currency: 'CVE',
      totals: { expense: '1500.50', donation: '3000.00', revenue: '0.00' },
      donations: { organization: { count: 1, total: '3000.00' }, person: { count: 0 } },
      suppliers: [{ name: '[DEMO] Som & Luz, Lda.', total: '1500.50', count: 1 }],
    });
    expect(summary.body.months[2]).toMatchObject({ month: '03', expense: '1500.50' });
    expect(summary.body.years).toContain(2031);

    // A doação pública nunca tem nome.
    const list = await call(null, 'GET', '/finance/entries?year=2031&kind=donation');
    expect(list.body.data[0].counterparty).toEqual({ kind: 'organization', name: null });

    const csv = await call(null, 'GET', '/finance/entries.csv?year=2031');
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(String(csv.body)).toContain(
      '2031-03-15,expense,services,1500.50,CVE,organization,"[DEMO] Som & Luz, Lda."',
    );

    // Relatório em PDF (ADR-018): o mesmo resumo, etiquetado, no idioma pedido.
    const pdf = await call(null, 'GET', '/finance/report.pdf?year=2031&locale=en');
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toBe('inline; filename="transparencia-2031.pdf"');
    expect(String(pdf.body).startsWith('%PDF-1.7')).toBe(true);
    expect(String(pdf.body)).toContain('/Lang (en)');

    // Anular: fica visível, com o motivo, e sai dos totais.
    const voided = await call('ana', 'POST', `/admin/finance/entries/${donation.id}/void`, {
      reason: '[DEMO] Lançada em duplicado.',
    });
    expect(voided.body.status).toBe('voided');
    const after = await call(null, 'GET', '/finance/entries?year=2031&kind=donation');
    expect(after.body.data[0]).toMatchObject({
      status: 'voided',
      voidReason: '[DEMO] Lançada em duplicado.',
    });
    const total = await call(null, 'GET', '/finance/summary?year=2031');
    expect(total.body.totals.donation).toBe('0.00');

    const audit = await db.auditLog.findMany({
      where: { entityType: 'finance_entry', entityId: donation.id },
      select: { action: true, actorId: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit).toEqual([
      { action: 'finance.create', actorId: ana },
      { action: 'finance.update', actorId: bruno },
      { action: 'finance.confirm', actorId: ana },
      { action: 'finance.void', actorId: ana },
    ]);
  });

  const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((e) => e.id);
  const consolePath = (slug: string) => `/console/organizations/${slug}/finance/entries`;
  async function save(who: string, path: string, body: object) {
    const res = await call(who, 'POST', path, body);
    expect(res.status).toBe(201);
    entries.push(res.body.id);
    return res.body as { id: string; lawWarnings: string[] };
  }

  it('cada dono com as suas contas: a plataforma e cada organização (3B.9a)', async () => {
    const path = consolePath(party.slug);
    // A tesouraria da plataforma não entra na organização, nem a da organização na plataforma.
    expect((await call('ana', 'GET', path)).status).toBe(404);
    expect((await call('carla', 'GET', '/admin/finance/entries')).status).toBe(403);

    const entry = await save('carla', path, { ...expense, paymentMethod: 'bank' });
    expect(entry.lawWarnings).toEqual([]);
    // Só existe no painel do dono.
    expect((await call('ana', 'GET', `/admin/finance/entries/${entry.id}`)).status).toBe(404);
    expect(
      (await call('carla-associacao', 'GET', `${consolePath(association.slug)}/${entry.id}`))
        .status,
    ).toBe(404);
    // A direção também gere as contas: confirma o que a tesouraria lançou (quatro olhos).
    const ok = await call('diana', 'POST', `${path}/${entry.id}/confirm`);
    expect(ok.status).toBe(200);

    // Público: nas contas da organização, nunca nas da plataforma.
    const mine = await call(null, 'GET', `/finance/entries?year=2031&organization=${party.slug}`);
    expect(ids(mine)).toEqual([entry.id]);
    expect(mine.body.data[0].paymentMethod).toBe('bank');
    expect(ids(await call(null, 'GET', '/finance/entries?year=2031'))).not.toContain(entry.id);
    expect((await call(null, 'GET', '/finance/summary?organization=nao-existe')).status).toBe(404);
    const csv = await call(
      null,
      'GET',
      `/finance/entries.csv?year=2031&organization=${party.slug}`,
    );
    expect(csv.headers['content-disposition']).toBe(
      `attachment; filename="transparencia-${party.slug}-2031.csv"`,
    );
    expect(String(csv.body)).toContain('"[DEMO] Som & Luz, Lda.",bank,');
    const pdf = await call(null, 'GET', `/finance/report.pdf?year=2031&organization=${party.slug}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-disposition']).toBe(
      `inline; filename="transparencia-${party.slug}-2031.pdf"`,
    );
  });

  it('nos partidos, os avisos da lei pedem confirmação e ficam registados', async () => {
    const path = consolePath(party.slug);
    const cash = {
      kind: 'donation',
      date: '2031-05-02',
      amount: '20000',
      counterpartyKind: 'person',
      paymentMethod: 'cash',
      description: '[DEMO] Doação em numerário (teste).',
    };
    // Acima de 10 000$00 fora do banco (art. 24.º, n.º 5): avisa e não grava.
    const warned = await call('carla', 'POST', path, cash);
    expect(warned.status).toBe(409);
    expect(warned.body.error.details).toEqual([{ path: 'law', issue: 'cash_over_limit' }]);
    const saved = await save('carla', path, { ...cash, acknowledgeLaw: true });
    expect(saved.lawWarnings).toEqual(['cash_over_limit']);
    const audit = await db.auditLog.findFirst({
      where: { entityType: 'finance_entry', entityId: saved.id, action: 'finance.create' },
      select: { after: true },
    });
    expect(audit?.after).toMatchObject({ lawWarnings: ['cash_over_limit'], paymentMethod: 'cash' });

    // Uma pessoa acima de 500 000$00 (art. 24.º, n.º 3), pelo banco: só esse aviso.
    const person = await call('carla', 'POST', path, {
      ...cash,
      amount: '600000',
      paymentMethod: 'bank',
    });
    expect(person.body.error.details).toEqual([{ path: 'law', issue: 'person_over_limit' }]);

    // Anónima acima de 100 000$00 e de 2% das receitas do ano até agora (art. 24.º, n.º 4).
    const anonymous = { ...cash, counterpartyKind: 'anonymous', paymentMethod: 'bank' };
    const anon = await call('carla', 'POST', path, { ...anonymous, amount: '150000' });
    expect(anon.body.error.details).toEqual([
      { path: 'law', issue: 'anonymous_over_limit' },
      { path: 'law', issue: 'anonymous_over_share' },
    ]);
    // Com receitas que cheguem, uma anónima pequena já não avisa.
    await save('carla', path, {
      kind: 'revenue',
      category: 'membership_fees',
      date: '2031-01-31',
      amount: '10000000',
      paymentMethod: 'bank',
      description: '[DEMO] Quotas do ano (teste).',
    });
    const small = await save('carla', path, { ...anonymous, amount: '50000' });
    expect(small.lawWarnings).toEqual([]);
    // Editar volta a verificar, com a entrada como fica.
    const edit = `${path}/${small.id}`;
    const raised = await call('carla', 'PATCH', edit, { amount: '150000' });
    expect(raised.status).toBe(409);
    expect(raised.body.error.details).toEqual([{ path: 'law', issue: 'anonymous_over_limit' }]);
    const accepted = await call('carla', 'PATCH', edit, { amount: '150000', acknowledgeLaw: true });
    expect(accepted.body).toMatchObject({
      amount: '150000.00',
      lawWarnings: ['anonymous_over_limit'],
    });
    // Quem confirma vê os avisos; no público, as anónimas contam à parte.
    const confirmed = await call('diana', 'POST', `${edit}/confirm`);
    expect(confirmed.body.lawWarnings).toEqual(['anonymous_over_limit']);
    const summary = await call(
      null,
      'GET',
      `/finance/summary?year=2031&organization=${party.slug}`,
    );
    expect(summary.body.donations.anonymous).toEqual({ count: 1, total: '150000.00' });
    const listed = await call(null, 'GET', `/finance/entries?year=2031&organization=${party.slug}`);
    expect(listed.body.data.find((e: { id: string }) => e.id === small.id)).not.toHaveProperty(
      'lawWarnings',
    );

    // Despesa em numerário (art. 32.º, n.º 2).
    const spent = await call('carla', 'POST', path, { ...expense, paymentMethod: 'cash' });
    expect(spent.body.error.details).toEqual([{ path: 'law', issue: 'cash_expense' }]);
    // Anónimo só nas doações.
    const odd = await call('carla', 'POST', path, {
      ...expense,
      counterpartyKind: 'anonymous',
      counterpartyName: null,
    });
    expect(odd.status).toBe(400);
  });

  it('numa associação não há avisos; numa organização suspensa, só se lê', async () => {
    const entry = await save('carla-associacao', consolePath(association.slug), {
      kind: 'donation',
      date: '2031-06-01',
      amount: '20000',
      counterpartyKind: 'anonymous',
      paymentMethod: 'cash',
      description: '[DEMO] Doação anónima numa associação (teste).',
    });
    expect(entry.lawWarnings).toEqual([]);

    await db.organization.update({ where: { id: party.id }, data: { status: 'suspended' } });
    try {
      const path = consolePath(party.slug);
      expect((await call('carla', 'GET', path)).status).toBe(200);
      const blocked = await call('carla', 'POST', path, { ...expense, paymentMethod: 'bank' });
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.details).toEqual([{ path: 'organization', issue: 'suspended' }]);
      // E deixa de ter contas públicas.
      expect((await call(null, 'GET', `/finance/entries?organization=${party.slug}`)).status).toBe(
        404,
      );
    } finally {
      await db.organization.update({ where: { id: party.id }, data: { status: 'verified' } });
    }
  });
});
