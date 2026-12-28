/**
 * Transparência (entrega 3.2) contra a BD real (desenvolvimento): entradas lançadas por
 * uma pessoa da tesouraria e confirmadas por outra (quatro olhos, também na BD), sem
 * nomes de doadores nem de pessoas singulares, resumo do ano, CSV e anulação visível.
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
  const principals = new Map<string, Principal>();
  const entries: string[] = [];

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
    ] as const) {
      await db.user.create({
        data: { id, isDemo: true, profile: { create: { displayName: name } } },
      });
    }
    const s = { sessionId: '00000000-0000-4000-8000-000000000000' };
    principals.set('ana', { ...s, userId: ana, aal: 'aal2', roles: [{ role: 'FINANCE' }] });
    principals.set('bruno', { ...s, userId: bruno, aal: 'aal2', roles: [{ role: 'FINANCE' }] });
    principals.set('membro', { ...s, userId: membro, aal: 'aal1', roles: [{ role: 'MEMBER' }] });
    app = await buildTestApp({ db, auth: fakeAuth });
  });

  afterAll(async () => {
    await db.financeEntry.deleteMany({ where: { id: { in: entries } } });
    await db.user.deleteMany({ where: { id: { in: [ana, bruno, membro] } } });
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
});
