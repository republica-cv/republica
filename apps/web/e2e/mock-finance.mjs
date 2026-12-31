/**
 * Transparência simulada para os E2E (entregas 3.2b e 3.2c): entradas confirmadas e
 * anuladas, o resumo do ano e o CSV, e a gestão no painel (finance:manage, quatro olhos),
 * no formato exato do contrato. As regras completas são testadas na API. Aqui, as entradas
 * de base são as do Movimento Libertário (e as do painel da plataforma); cada organização do
 * painel das organizações tem as suas (3B.9b), e no partido há os avisos da lei mais simples.
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';
const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const YEAR = 2026;

const baseEntries = [
  {
    id: uuid(9701),
    kind: 'revenue',
    category: 'membership_fees',
    date: '2026-01-31',
    amount: '45000.00',
    counterparty: { kind: null, name: null },
    description: '[DEMO] Quotas E2E de janeiro.',
  },
  {
    id: uuid(9702),
    kind: 'expense',
    category: 'rent',
    date: '2026-02-05',
    amount: '30000.00',
    counterparty: { kind: 'organization', name: '[DEMO] Imobiliária E2E, Lda.' },
    description: '[DEMO] Renda E2E da sede.',
    document: { slug: 'e2e-documento-4', title: '[DEMO] Documento E2E 4' },
  },
  {
    id: uuid(9703),
    kind: 'expense',
    category: 'travel',
    date: '2026-03-08',
    amount: '8200.00',
    counterparty: { kind: 'person', name: null },
    description: '[DEMO] Deslocação E2E para um encontro.',
  },
  {
    id: uuid(9704),
    kind: 'donation',
    category: null,
    date: '2026-02-10',
    amount: '10000.00',
    counterparty: { kind: 'person', name: null },
    description: '[DEMO] Doação E2E de um particular.',
  },
  {
    id: uuid(9705),
    kind: 'donation',
    category: null,
    date: '2026-03-02',
    amount: '25000.00',
    counterparty: { kind: 'organization', name: null },
    description: '[DEMO] Doação E2E de uma empresa.',
  },
  {
    id: uuid(9706),
    kind: 'expense',
    category: 'services',
    date: '2026-03-20',
    amount: '999.00',
    counterparty: { kind: 'organization', name: '[DEMO] Serviços E2E' },
    description: '[DEMO] Despesa E2E lançada em duplicado.',
    status: 'voided',
    voidReason: '[DEMO] Lançada em duplicado.',
  },
].map((e) => ({
  preparedBy: { id: 'tesouraria-demo', name: '[DEMO] Tesouraria' },
  confirmedBy: { id: 'admin-demo', name: '[DEMO] Administração' },
  document: null,
  status: 'published',
  voidReason: null,
  paymentMethod: 'bank',
  lawWarnings: [],
  ...e,
  currency: 'CVE',
  voidedAt: e.status === 'voided' ? '2026-03-21T10:00:00.000Z' : null,
  publishedAt: `${e.date}T12:00:00.000Z`,
  isDemo: true,
}));

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

/** Na gestão: o estado (também por confirmar) e quem preparou e confirmou. */
const adminView = (e, userId) => ({
  ...e,
  status: e.status,
  publishedAt: e.status === 'pending' ? null : e.publishedAt,
  preparedBy: e.preparedBy ? { name: e.preparedBy.name } : null,
  confirmedBy: e.confirmedBy ? { name: e.confirmedBy.name } : null,
  canConfirm: e.status === 'pending' && e.preparedBy?.id !== userId,
  createdAt: '2026-03-01T10:00:00.000Z',
  updatedAt: '2026-03-01T10:00:00.000Z',
});
const publicView = ({ preparedBy: _p, confirmedBy: _c, lawWarnings: _l, ...e }) => e;

/** As contas de cada organização no painel delas (3B.9b), por slug. */
const byOrganization = new Map();
const ownEntries = (slug) => {
  if (!byOrganization.has(slug)) byOrganization.set(slug, []);
  return byOrganization.get(slug);
};
/** Os partidos simulados (com os avisos da Lei n.º 102/V/99). */
const PARTIES = new Set(['demo-partido-e2e']);

/** Os avisos da lei mais simples (as percentagens do ano são testadas na API). */
function lawWarnings(e) {
  const amount = Number(e.amount);
  const warnings = [];
  if (e.kind === 'expense' && e.paymentMethod === 'cash') warnings.push('cash_expense');
  if (e.kind !== 'donation') return warnings;
  if (amount > 10000 && e.paymentMethod !== 'bank') warnings.push('cash_over_limit');
  if (e.counterparty.kind === 'person' && amount > 500000) warnings.push('person_over_limit');
  if (e.counterparty.kind === 'anonymous' && amount > 100000) warnings.push('anonymous_over_limit');
  return warnings;
}

function handleAdmin(method, pathname, searchParams, headers, body) {
  const admin =
    /^\/api\/v1\/admin\/finance\/entries(?:\/([0-9a-f-]{36})(?:\/(confirm|void))?)?$/.exec(
      pathname,
    );
  // No painel das organizações, a permissão nela já foi verificada (mock-console.mjs).
  const own = admin
    ? null
    : /^\/api\/v1\/console\/organizations\/([a-z0-9-]+)\/finance\/entries(?:\/([0-9a-f-]{36})(?:\/(confirm|void))?)?$/.exec(
        pathname,
      );
  const m = admin ?? (own && [own[0], own[2], own[3]]);
  if (!m) return undefined;
  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  if (admin && !permissionsOf(current.user, current.session).includes('finance:manage')) {
    return fail(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  const entries = own ? ownEntries(own[1]) : baseEntries;
  const party = own ? PARTIES.has(own[1]) : false;
  /** Nos partidos, sem `acknowledgeLaw`: CONFLICT com os avisos; com ele, ficam na entrada. */
  const law = (e, acknowledged) => {
    const warnings = party ? lawWarnings(e) : [];
    if (warnings.length > 0 && !acknowledged) {
      return fail(
        409,
        'CONFLICT',
        warnings.map((issue) => ({ path: 'law', issue })),
      );
    }
    e.lawWarnings = warnings;
    return null;
  };
  const me = { id: current.user.id, name: current.user.name };
  const [, id, action] = m;
  const conflict = (issue) => fail(409, 'CONFLICT', [{ path: 'entry', issue }]);
  if (!id && method === 'GET') {
    const status = searchParams.get('status');
    const list = entries
      .filter((e) => !status || e.status === status)
      .sort((a, b) => b.date.localeCompare(a.date));
    return { status: 200, body: { data: list.map((e) => adminView(e, me.id)), nextCursor: null } };
  }
  if (!id && method === 'POST') {
    const e = {
      id: randomUUID(),
      kind: body.kind,
      category: body.category ?? null,
      date: body.date,
      amount: Number(body.amount).toFixed(2),
      currency: 'CVE',
      counterparty: {
        kind: body.counterpartyKind ?? null,
        name:
          body.counterpartyKind === 'organization' && body.kind !== 'donation'
            ? body.counterpartyName
            : null,
      },
      paymentMethod: body.paymentMethod ?? null,
      description: body.description,
      document: null,
      status: 'pending',
      voidReason: null,
      voidedAt: null,
      publishedAt: null,
      isDemo: true,
      preparedBy: me,
      confirmedBy: null,
    };
    const refused = law(e, body.acknowledgeLaw);
    if (refused) return refused;
    entries.push(e);
    return { status: 201, body: adminView(e, me.id) };
  }
  const e = entries.find((x) => x.id === id);
  if (!e) return fail(404, 'NOT_FOUND');
  if (method === 'GET' && !action) return { status: 200, body: adminView(e, me.id) };
  if (method === 'PATCH' && !action) {
    if (e.status !== 'pending') return conflict('locked');
    if (body.description) e.description = body.description;
    if (body.amount) e.amount = Number(body.amount).toFixed(2);
    if (body.paymentMethod !== undefined) e.paymentMethod = body.paymentMethod;
    const refused = law(e, body.acknowledgeLaw);
    if (refused) return refused;
    e.preparedBy = me;
    return { status: 200, body: adminView(e, me.id) };
  }
  if (method === 'POST' && action === 'confirm') {
    if (e.status !== 'pending') return conflict('already_confirmed');
    if (e.preparedBy?.id === me.id) return conflict('same_person');
    Object.assign(e, {
      status: 'published',
      confirmedBy: me,
      publishedAt: new Date().toISOString(),
    });
    return { status: 200, body: adminView(e, me.id) };
  }
  if (method === 'POST' && action === 'void') {
    if (e.status !== 'published') return conflict('not_published');
    Object.assign(e, {
      status: 'voided',
      voidReason: body.reason,
      voidedAt: new Date().toISOString(),
    });
    return { status: 200, body: adminView(e, me.id) };
  }
  if (method === 'DELETE' && !action) {
    if (e.status !== 'pending') return conflict('locked');
    entries.splice(entries.indexOf(e), 1);
    return { status: 204, body: null };
  }
  return undefined;
}

const cents = (v) => Math.round(Number(v) * 100);
const money = (c) => (c / 100).toFixed(2);

function summary(entries) {
  const live = entries.filter((e) => e.status === 'published');
  const totals = { revenue: 0, expense: 0, donation: 0, contract: 0 };
  const months = Array.from({ length: 12 }, () => ({ revenue: 0, expense: 0, donation: 0 }));
  const categories = new Map();
  const donations = {
    person: { count: 0, total: 0 },
    organization: { count: 0, total: 0 },
    anonymous: { count: 0, total: 0 },
  };
  const suppliers = new Map();
  for (const e of live) {
    const c = cents(e.amount);
    totals[e.kind] += c;
    const m = months[Number(e.date.slice(5, 7)) - 1];
    if (e.kind !== 'contract') m[e.kind] += c;
    if (e.category) {
      const key = `${e.kind}:${e.category}`;
      categories.set(key, (categories.get(key) ?? 0) + c);
    }
    if (e.kind === 'donation') {
      donations[e.counterparty.kind].count += 1;
      donations[e.counterparty.kind].total += c;
    }
    if ((e.kind === 'expense' || e.kind === 'contract') && e.counterparty.name) {
      const s = suppliers.get(e.counterparty.name) ?? { total: 0, count: 0 };
      suppliers.set(e.counterparty.name, { total: s.total + c, count: s.count + 1 });
    }
  }
  return {
    year: YEAR,
    currency: 'CVE',
    years: [YEAR],
    totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, money(v)])),
    months: months.map((m, i) => ({
      month: String(i + 1).padStart(2, '0'),
      revenue: money(m.revenue),
      expense: money(m.expense),
      donation: money(m.donation),
    })),
    byCategory: [...categories.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key, total]) => {
        const [kind, category] = key.split(':');
        return { kind, category, total: money(total) };
      }),
    donations: {
      person: { count: donations.person.count, total: money(donations.person.total) },
      organization: {
        count: donations.organization.count,
        total: money(donations.organization.total),
      },
      anonymous: { count: donations.anonymous.count, total: money(donations.anonymous.total) },
    },
    suppliers: [...suppliers.entries()].map(([name, s]) => ({
      name,
      total: money(s.total),
      count: s.count,
    })),
  };
}

export function handleFinance(method, pathname, searchParams, headers, body) {
  const admin = handleAdmin(method, pathname, searchParams, headers, body);
  if (admin) return admin;
  if (method !== 'GET' || !pathname.startsWith('/api/v1/finance')) return undefined;
  // As de base são do Movimento Libertário; as outras organizações têm as suas.
  const owner = searchParams.get('organization');
  const entries = !owner || owner === 'libertario' ? baseEntries : ownEntries(owner);
  if (pathname === '/api/v1/finance/summary') return { status: 200, body: summary(entries) };
  if (pathname === '/api/v1/finance/entries') {
    const kind = searchParams.get('kind');
    const limit = Number(searchParams.get('limit') ?? 20);
    const list = entries
      .filter((e) => e.status !== 'pending' && (!kind || e.kind === kind))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
    return { status: 200, body: { data: list.map(publicView), nextCursor: null } };
  }
  if (pathname === '/api/v1/finance/entries.csv') {
    return {
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      body: 'date,kind,category,amount,currency,counterparty_kind,counterparty_name,payment_method,description,document,status,void_reason\r\n',
    };
  }
  return undefined;
}
