/**
 * Território e Diáspora simulados para os E2E (entregas 3.3b e 3.3c): ilhas e concelhos
 * com o número de núcleos, núcleos e comunidades publicados, e a gestão no painel
 * (territory:manage: a coordenação regional só na sua ilha; comunidades só da equipa
 * nacional), no formato exato do contrato. Sem pessoas: só funções e emails genéricos.
 * O que o painel cria ou muda fica numa cópia à parte: os E2E da web e do painel usam a
 * mesma API simulada e não se cruzam. As regras completas são testadas na API.
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';
const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;

/** As 9 ilhas e os 22 concelhos (os nomes e slugs da base de dados). */
const ISLANDS = [
  ['santo-antao', 'Santo Antão', ['Paul', 'Porto Novo', 'Ribeira Grande']],
  ['sao-vicente', 'São Vicente', ['São Vicente']],
  ['sao-nicolau', 'São Nicolau', ['Ribeira Brava', 'Tarrafal de São Nicolau']],
  ['sal', 'Sal', ['Sal']],
  ['boa-vista', 'Boa Vista', ['Boa Vista']],
  ['maio', 'Maio', ['Maio']],
  [
    'santiago',
    'Santiago',
    [
      'Praia',
      'Ribeira Grande de Santiago',
      'Santa Catarina',
      'Santa Cruz',
      'São Domingos',
      'São Lourenço dos Órgãos',
      'São Miguel',
      'São Salvador do Mundo',
      'Tarrafal',
    ],
  ],
  ['fogo', 'Fogo', ['Mosteiros', 'Santa Catarina do Fogo', 'São Filipe']],
  ['brava', 'Brava', ['Brava']],
];
const slugify = (t) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const regions = ISLANDS.map(([slug, name, municipalities]) => ({
  slug,
  name,
  municipalities: municipalities.map((m) => ({ slug: slugify(m), name: m })),
}));
const place = (municipality) => {
  const region = regions.find((r) => r.municipalities.some((m) => m.slug === municipality));
  const m = region.municipalities.find((x) => x.slug === municipality);
  return {
    municipality: { slug: m.slug, name: m.name },
    region: { slug: region.slug, name: region.name },
  };
};

const chapters = [
  {
    id: uuid(9801),
    slug: 'e2e-nucleo-da-praia',
    name: '[DEMO] Núcleo E2E da Praia',
    description: '[DEMO] Núcleo local de teste.',
    email: 'praia.e2e@example.org',
    functions: ['Coordenação', 'Comunicação', 'Voluntariado'],
    ...place('praia'),
    publishedAt: '2026-11-20T10:00:00.000Z',
    isDemo: true,
    events: [
      {
        slug: 'e2e-encontro-na-praia',
        title: '[DEMO] Encontro E2E na Praia',
        startsAt: '2027-01-15T18:00:00.000Z',
        timeZone: 'Atlantic/Cape_Verde',
      },
    ],
    proposals: [{ slug: 'e2e-proposta-agua', title: '[DEMO] Proposta E2E sobre a água' }],
    opportunities: [],
  },
  {
    id: uuid(9802),
    slug: 'e2e-nucleo-de-assomada',
    name: '[DEMO] Núcleo E2E de Assomada',
    description: null,
    email: null,
    functions: ['Coordenação'],
    ...place('santa-catarina'),
    publishedAt: '2026-11-21T10:00:00.000Z',
    isDemo: true,
    events: [],
    proposals: [],
    opportunities: [],
  },
  {
    id: uuid(9803),
    slug: 'e2e-nucleo-de-sao-vicente',
    name: '[DEMO] Núcleo E2E de São Vicente',
    description: '[DEMO] Núcleo local de teste.',
    email: 'saovicente.e2e@example.org',
    functions: ['Coordenação', 'Juventude'],
    ...place('sao-vicente'),
    publishedAt: '2026-11-22T10:00:00.000Z',
    isDemo: true,
    events: [],
    proposals: [],
    opportunities: [
      { slug: 'e2e-voluntariado-mindelo', title: '[DEMO] Voluntariado E2E no Mindelo' },
    ],
  },
];

const communities = [
  {
    id: uuid(9811),
    slug: 'e2e-comunidade-em-portugal',
    country: 'PT',
    name: '[DEMO] Comunidade E2E em Portugal',
    description: '[DEMO] Comunidade da diáspora de teste.',
    email: 'pt.e2e@example.org',
    functions: ['Coordenação', 'Comunicação'],
    publishedAt: '2026-11-20T10:00:00.000Z',
    isDemo: true,
  },
  {
    id: uuid(9812),
    slug: 'e2e-comunidade-em-lisboa',
    country: 'PT',
    name: '[DEMO] Comunidade E2E em Lisboa',
    description: null,
    email: null,
    functions: ['Coordenação'],
    publishedAt: '2026-11-21T10:00:00.000Z',
    isDemo: true,
  },
  {
    id: uuid(9813),
    slug: 'e2e-comunidade-nos-estados-unidos',
    country: 'US',
    name: '[DEMO] Comunidade E2E nos Estados Unidos',
    description: '[DEMO] Comunidade da diáspora de teste.',
    email: 'us.e2e@example.org',
    functions: ['Coordenação'],
    publishedAt: '2026-11-22T10:00:00.000Z',
    isDemo: true,
  },
];

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});
const listed = ({ events: _e, proposals: _p, opportunities: _o, ...c }) => c;
const byName = (a, b) => a.name.localeCompare(b.name);

function summary() {
  const count = (slug) => chapters.filter((c) => c.municipality.slug === slug).length;
  return {
    regions: regions.map((r) => {
      const municipalities = r.municipalities.map((m) => ({ ...m, chapters: count(m.slug) }));
      return {
        slug: r.slug,
        name: r.name,
        chapters: municipalities.reduce((sum, m) => sum + m.chapters, 0),
        municipalities,
      };
    }),
    diaspora: {
      communities: communities.length,
      countries: [...new Set(communities.map((c) => c.country))].sort(),
    },
  };
}

// ───────────────────────── Gestão no painel (3.3c) ─────────────────────────

const stamp = '2026-11-20T10:00:00.000Z';
const adminChapters = chapters.map((c) => ({
  ...listed(c),
  status: 'published',
  createdAt: stamp,
  updatedAt: stamp,
}));
const adminCommunities = communities.map((c) => ({
  ...c,
  status: 'published',
  createdAt: stamp,
  updatedAt: stamp,
}));
const slugOf = (name) =>
  `${name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${Math.random().toString(36).slice(2, 6)}`;

/** Funções sem repetições (até 10) e email com forma de email, como os esquemas Zod. */
function invalid(body) {
  const details = [];
  if (!String(body.name ?? '').trim()) details.push({ path: 'body.name', issue: 'required' });
  const fns = body.functions ?? [];
  if (fns.length > 10 || new Set(fns.map((f) => f.toLowerCase())).size !== fns.length)
    details.push({ path: 'body.functions', issue: 'invalid' });
  if (body.email && !/^\S+@\S+\.\S+$/.test(body.email))
    details.push({ path: 'body.email', issue: 'invalid' });
  return details.length ? fail(400, 'VALIDATION_ERROR', details) : null;
}

function handleAdmin(method, pathname, headers, body) {
  const m =
    /^\/api\/v1\/admin\/(territory\/chapters|diaspora\/communities)(?:\/([0-9a-f-]{36})(?:\/(publish|archive))?)?$/.exec(
      pathname,
    );
  if (!m) return undefined;
  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  if (!permissionsOf(current.user, current.session).includes('territory:manage')) {
    return fail(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  // Âmbito: a coordenação regional só a sua ilha; as comunidades são da equipa nacional.
  const scope = current.user.role === 'REGIONAL_ADMIN' ? current.user.scopeRegion : null;
  const [, resource, id, action] = m;
  const isChapter = resource === 'territory/chapters';
  if (!isChapter && scope) return fail(403, 'FORBIDDEN');
  const store = isChapter ? adminChapters : adminCommunities;
  const visible = (u) => !isChapter || !scope || u.region.slug === scope;
  const conflict = (issue) => fail(409, 'CONFLICT', [{ path: 'status', issue }]);

  if (!id && method === 'GET') {
    return { status: 200, body: { data: store.filter(visible).sort(byName) } };
  }
  if (!id && method === 'POST') {
    const bad = invalid(body);
    if (bad) return bad;
    const now = new Date().toISOString();
    const unit = {
      id: randomUUID(),
      slug: slugOf(body.name),
      name: body.name,
      description: body.description || null,
      email: body.email || null,
      functions: body.functions ?? [],
      publishedAt: null,
      isDemo: true,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    };
    if (isChapter) {
      const where = regions.find((r) => r.municipalities.some((x) => x.slug === body.municipality));
      if (!where)
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.municipality', issue: 'invalid' }]);
      if (scope && where.slug !== scope) {
        return fail(400, 'VALIDATION_ERROR', [
          { path: 'body.municipality', issue: 'out_of_scope' },
        ]);
      }
      Object.assign(unit, place(body.municipality));
    } else {
      unit.country = body.country;
    }
    store.push(unit);
    return { status: 201, body: unit };
  }
  const unit = store.find((u) => u.id === id && visible(u));
  if (!unit) return fail(404, 'NOT_FOUND');
  if (method === 'GET' && !action) return { status: 200, body: unit };
  if (method === 'PATCH' && !action) {
    const bad = invalid({ ...unit, ...body });
    if (bad) return bad;
    for (const key of ['name', 'functions', 'country'])
      if (body[key] !== undefined) unit[key] = body[key];
    if (body.description !== undefined) unit.description = body.description || null;
    if (body.email !== undefined) unit.email = body.email || null;
    if (isChapter && body.municipality && body.municipality !== unit.municipality.slug) {
      const where = regions.find((r) => r.municipalities.some((x) => x.slug === body.municipality));
      if (!where || (scope && where.slug !== scope)) {
        return fail(400, 'VALIDATION_ERROR', [
          { path: 'body.municipality', issue: 'out_of_scope' },
        ]);
      }
      Object.assign(unit, place(body.municipality));
    }
    unit.updatedAt = new Date().toISOString();
    return { status: 200, body: unit };
  }
  if (method === 'POST' && action === 'publish') {
    if (unit.status === 'published') return conflict('already_published');
    unit.status = 'published';
    unit.publishedAt ??= new Date().toISOString();
    return { status: 200, body: unit };
  }
  if (method === 'POST' && action === 'archive') {
    if (unit.status !== 'published') return conflict('not_published');
    unit.status = 'archived';
    return { status: 200, body: unit };
  }
  if (method === 'DELETE' && !action && isChapter) {
    if (unit.status !== 'draft' || unit.publishedAt) return conflict('locked');
    store.splice(store.indexOf(unit), 1);
    return { status: 204, body: null };
  }
  return fail(404, 'NOT_FOUND');
}

export function handleTerritory(method, pathname, searchParams, headers, body) {
  const admin = handleAdmin(method, pathname, headers, body);
  if (admin) return admin;
  if (method !== 'GET') return undefined;
  if (pathname === '/api/v1/territory/summary') return { status: 200, body: summary() };
  if (pathname === '/api/v1/territory/chapters') {
    const region = searchParams.get('region');
    const municipality = searchParams.get('municipality');
    const data = chapters
      .filter((c) => !region || c.region.slug === region)
      .filter((c) => !municipality || c.municipality.slug === municipality)
      .sort(byName)
      .map(listed);
    return { status: 200, body: { data } };
  }
  const chapter = /^\/api\/v1\/territory\/chapters\/([a-z0-9-]+)$/.exec(pathname);
  if (chapter) {
    const c = chapters.find((x) => x.slug === chapter[1]);
    return c ? { status: 200, body: c } : fail(404, 'NOT_FOUND');
  }
  if (pathname === '/api/v1/diaspora/communities') {
    const country = searchParams.get('country');
    const data = communities.filter((c) => !country || c.country === country).sort(byName);
    return { status: 200, body: { data } };
  }
  const community = /^\/api\/v1\/diaspora\/communities\/([a-z0-9-]+)$/.exec(pathname);
  if (community) {
    const c = communities.find((x) => x.slug === community[1]);
    return c ? { status: 200, body: c } : fail(404, 'NOT_FOUND');
  }
  return undefined;
}
