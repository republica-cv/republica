/**
 * Observatório simulado para os E2E (entrega 3.1b): indicadores publicados, histórico e
 * CSV, no formato exato do contrato. As regras (fonte obrigatória, publicar só com
 * valores, auditoria) são testadas na API.
 */
const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;

const indicators = [
  {
    id: uuid(9901),
    slug: 'e2e-taxa-de-desemprego',
    theme: 'unemployment',
    title: '[DEMO] Taxa de desemprego E2E',
    description: '[DEMO] Indicador de teste.',
    unit: '%',
    decimals: 1,
    frequency: 'year',
    source: { name: '[DEMO] Fonte E2E', url: 'https://example.org/e2e' },
    methodology: '[DEMO] Valores inventados para os testes automáticos.',
    values: [
      { period: '2021', value: 14.5, note: null },
      { period: '2022', value: 13, note: null },
      { period: '2023', value: 12.3, note: 'provisório' },
    ],
    status: 'published',
  },
  {
    id: uuid(9902),
    slug: 'e2e-hospedes',
    theme: 'tourism',
    title: '[DEMO] Hóspedes E2E',
    description: null,
    unit: 'hóspedes',
    decimals: 0,
    frequency: 'month',
    source: { name: '[DEMO] Fonte E2E', url: 'https://example.org/e2e' },
    methodology: '[DEMO] Valores inventados para os testes automáticos.',
    values: [
      { period: '2024-01', value: 61000, note: null },
      { period: '2024-02', value: 58000, note: null },
    ],
    status: 'published',
  },
  {
    id: uuid(9903),
    slug: 'e2e-rascunho',
    theme: 'water',
    title: '[DEMO] Rascunho E2E',
    description: null,
    unit: 'm³',
    decimals: 0,
    frequency: 'year',
    source: { name: '[DEMO] Fonte E2E', url: 'https://example.org/e2e' },
    methodology: '[DEMO] Valores inventados para os testes automáticos.',
    values: [],
    status: 'draft',
  },
];

const fail = (status, code) => ({
  status,
  body: { error: { code, message: 'x', details: [], requestId: 'e2e' } },
});

function summary(i) {
  const [previous, latest] =
    i.values.slice(-2).length === 2 ? i.values.slice(-2) : [null, i.values.at(-1) ?? null];
  return {
    id: i.id,
    slug: i.slug,
    theme: i.theme,
    title: i.title,
    description: i.description,
    unit: i.unit,
    decimals: i.decimals,
    frequency: i.frequency,
    source: i.source,
    methodology: i.methodology,
    latest,
    previous,
    valuesCount: i.values.length,
    updatedAt: '2026-12-01T10:00:00.000Z',
    publishedAt: i.status === 'draft' ? null : '2026-12-01T10:00:00.000Z',
    isDemo: true,
  };
}

const csvField = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function handleIndicators(method, pathname, searchParams) {
  if (method !== 'GET' || !pathname.startsWith('/api/v1/indicators')) return undefined;
  const published = indicators.filter((i) => i.status === 'published');
  if (pathname === '/api/v1/indicators') {
    const theme = searchParams.get('theme');
    return {
      status: 200,
      body: { data: published.filter((i) => !theme || i.theme === theme).map(summary) },
    };
  }
  const csv = /^\/api\/v1\/indicators\/([a-z0-9-]+)\/values\.csv$/.exec(pathname);
  if (csv) {
    const i = published.find((x) => x.slug === csv[1]);
    if (!i) return fail(404, 'NOT_FOUND');
    const lines = [
      'indicator,period,value,unit,source,source_url,note',
      ...i.values.map((v) =>
        [i.slug, v.period, String(v.value), i.unit, i.source.name, i.source.url, v.note ?? '']
          .map(csvField)
          .join(','),
      ),
    ];
    return {
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      body: `${lines.join('\r\n')}\r\n`,
    };
  }
  const detail = /^\/api\/v1\/indicators\/([a-z0-9-]+)$/.exec(pathname);
  if (detail) {
    const i = published.find((x) => x.slug === detail[1]);
    return i ? { status: 200, body: { ...summary(i), values: i.values } } : fail(404, 'NOT_FOUND');
  }
  return fail(404, 'NOT_FOUND');
}
