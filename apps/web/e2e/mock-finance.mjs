/**
 * Transparência simulada para os E2E (entrega 3.2b): entradas confirmadas e anuladas, o
 * resumo do ano e o CSV, no formato exato do contrato. As regras (quatro olhos, nomes,
 * contas exatas) são testadas na API.
 */
const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const YEAR = 2026;

const entries = [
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
  document: null,
  status: 'published',
  voidReason: null,
  ...e,
  currency: 'CVE',
  voidedAt: e.status === 'voided' ? '2026-03-21T10:00:00.000Z' : null,
  publishedAt: `${e.date}T12:00:00.000Z`,
  isDemo: true,
}));

const cents = (v) => Math.round(Number(v) * 100);
const money = (c) => (c / 100).toFixed(2);

function summary() {
  const live = entries.filter((e) => e.status === 'published');
  const totals = { revenue: 0, expense: 0, donation: 0, contract: 0 };
  const months = Array.from({ length: 12 }, () => ({ revenue: 0, expense: 0, donation: 0 }));
  const categories = new Map();
  const donations = { person: { count: 0, total: 0 }, organization: { count: 0, total: 0 } };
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
    },
    suppliers: [...suppliers.entries()].map(([name, s]) => ({
      name,
      total: money(s.total),
      count: s.count,
    })),
  };
}

export function handleFinance(method, pathname, searchParams) {
  if (method !== 'GET' || !pathname.startsWith('/api/v1/finance')) return undefined;
  if (pathname === '/api/v1/finance/summary') return { status: 200, body: summary() };
  if (pathname === '/api/v1/finance/entries') {
    const kind = searchParams.get('kind');
    const limit = Number(searchParams.get('limit') ?? 20);
    const list = entries
      .filter((e) => !kind || e.kind === kind)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
    return { status: 200, body: { data: list, nextCursor: null } };
  }
  if (pathname === '/api/v1/finance/entries.csv') {
    return {
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      body: 'date,kind,category,amount,currency,counterparty_kind,counterparty_name,description,document,status,void_reason\r\n',
    };
  }
  return undefined;
}
