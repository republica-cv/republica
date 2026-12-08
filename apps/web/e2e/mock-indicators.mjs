/**
 * Observatório simulado para os E2E (entregas 3.1b e 3.1c): indicadores publicados,
 * histórico e CSV, e a gestão no painel (data:manage), no formato exato do contrato. As
 * regras completas (fonte obrigatória, períodos, auditoria) são testadas na API.
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';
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

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});
const slugify = (t) =>
  `${t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${Math.random().toString(36).slice(2, 6)}`;
const PERIOD = { year: /^\d{4}$/, quarter: /^\d{4}-T[1-4]$/, month: /^\d{4}-(0[1-9]|1[0-2])$/ };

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
    publishedAt: i.publishedAt ?? (i.status === 'draft' ? null : '2026-12-01T10:00:00.000Z'),
    isDemo: true,
  };
}

const adminView = (i) => ({
  ...summary(i),
  values: i.values,
  status: i.status,
  createdAt: '2026-12-01T10:00:00.000Z',
});

/** Gestão no painel (data:manage, com MFA como na API real). */
function handleAdmin(method, pathname, searchParams, headers, body) {
  const admin =
    /^\/api\/v1\/admin\/indicators(?:\/([0-9a-f-]{36})(?:\/(values|publish|archive))?)?$/.exec(
      pathname,
    );
  if (!admin) return undefined;
  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  if (!permissionsOf(current.user, current.session).includes('data:manage')) {
    return fail(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  const [, id, action] = admin;
  if (!id && method === 'GET') {
    const status = searchParams.get('status');
    const list = indicators.filter((i) => !status || i.status === status);
    return {
      status: 200,
      body: {
        data: list.map((i) => ({
          ...summary(i),
          status: i.status,
          createdAt: '2026-12-01T10:00:00.000Z',
        })),
      },
    };
  }
  if (!id && method === 'POST') {
    if (!/^https:\/\/./.test(body.sourceUrl ?? '')) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'body.sourceUrl', issue: 'invalid' }]);
    }
    const i = {
      id: randomUUID(),
      slug: slugify(body.title ?? 'indicador'),
      theme: body.theme,
      title: body.title,
      description: body.description ?? null,
      unit: body.unit,
      decimals: body.decimals ?? 1,
      frequency: body.frequency ?? 'year',
      source: { name: body.sourceName, url: body.sourceUrl },
      methodology: body.methodology,
      values: [],
      status: 'draft',
      publishedAt: null,
    };
    indicators.push(i);
    return { status: 201, body: adminView(i) };
  }
  const i = indicators.find((x) => x.id === id);
  if (!i) return fail(404, 'NOT_FOUND');
  const conflict = (issue) => fail(409, 'CONFLICT', [{ path: 'indicator', issue }]);
  if (method === 'GET' && !action) return { status: 200, body: adminView(i) };
  if (method === 'PATCH' && !action) {
    if (i.status === 'archived') return conflict('archived');
    if (body.frequency && body.frequency !== i.frequency && i.values.length > 0) {
      return conflict('has_values');
    }
    const { sourceName, sourceUrl, description, ...rest } = body;
    Object.assign(i, rest);
    if (description !== undefined) i.description = description || null;
    if (sourceName !== undefined) i.source = { ...i.source, name: sourceName };
    if (sourceUrl !== undefined) i.source = { ...i.source, url: sourceUrl };
    return { status: 200, body: adminView(i) };
  }
  if (method === 'PUT' && action === 'values') {
    if (i.status === 'archived') return conflict('archived');
    const issues = body.values
      .map((v, n) =>
        PERIOD[i.frequency].test(v.period)
          ? null
          : { path: `body.values.${n}.period`, issue: 'period_format' },
      )
      .filter(Boolean);
    if (issues.length > 0) return fail(400, 'VALIDATION_ERROR', issues);
    i.values = [...body.values]
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((v) => ({ period: v.period, value: v.value, note: v.note ?? null }));
    return { status: 200, body: adminView(i) };
  }
  if (method === 'POST' && action === 'publish') {
    if (i.status === 'published') return conflict('already_published');
    if (i.values.length === 0) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'values', issue: 'required' }]);
    }
    Object.assign(i, {
      status: 'published',
      publishedAt: i.publishedAt ?? new Date().toISOString(),
    });
    return { status: 200, body: adminView(i) };
  }
  if (method === 'POST' && action === 'archive') {
    if (i.status !== 'published') return conflict('not_published');
    i.status = 'archived';
    return { status: 200, body: adminView(i) };
  }
  if (method === 'DELETE' && !action) {
    if (i.status !== 'draft' || i.publishedAt) return conflict('locked');
    indicators.splice(indicators.indexOf(i), 1);
    return { status: 204, body: null };
  }
  return undefined;
}

const csvField = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function handleIndicators(method, pathname, searchParams, headers, body) {
  const admin = handleAdmin(method, pathname, searchParams, headers, body);
  if (admin) return admin;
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
