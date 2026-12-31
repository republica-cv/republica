/**
 * Painel das organizações simulado para os E2E (entrega 3B.3b): as organizações onde a
 * conta tem papel, o perfil e a equipa, no formato exato do contrato (ADR-019). Cada sessão
 * muda uma cópia própria: os testes correm em paralelo (computador e telemóvel) e não se
 * cruzam. As regras completas são testadas na API (console.integration.test.ts).
 *
 * Também o pedido de registo (3B.4b, com o comprovativo no storage simulado) e a revisão
 * pela equipa da plataforma, cada uma com a sua cópia por sessão; o caminho completo é
 * testado na API (organization-requests.integration.test.ts).
 *
 * O conteúdo de cada organização (3B.8c-2) usa o CMS simulado (mock-cms.mjs), com os itens à
 * parte por sessão e organização; membro@e2e.test é filiado do partido (escreve propostas).
 */
import { randomUUID } from 'node:crypto';
import { accountByEmail, sessionOf } from './mock-auth.mjs';
import { createdItems, handleCmsItem, storageUrl, uploadedBytes } from './mock-cms.mjs';

/** Um PNG de 1×1 (os símbolos simulados, 3B.5d). */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const PNG_SIGNATURE = PNG.subarray(0, 8);

const error = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

/** O conteúdo (3B.8c): a direção e os editores escrevem, reveem e publicam. */
const CONTENT = [
  'proposal:create',
  'proposal:edit',
  'proposal:publish',
  'proposal:archive',
  'proposal:read_unpublished',
  'post:create',
  'post:edit',
  'post:publish',
  'document:create',
  'document:edit',
  'document:publish',
];

/** Permissões de cada papel dentro de uma organização (só as que o painel usa). */
const ROLE_PERMISSIONS = {
  ORG_ADMIN: [
    'organization:manage',
    'member:manage',
    'poll:manage',
    'consultation:manage',
    'event:manage',
    // As contas (3B.9b), com a tesouraria.
    'finance:manage',
    ...CONTENT,
  ],
  EDITOR: [...CONTENT, 'event:manage', 'poll:manage', 'consultation:manage'],
  FINANCE: ['finance:manage'],
};
const TEAM_ROLES = [...Object.keys(ROLE_PERMISSIONS), 'REGIONAL_ADMIN', 'LOCAL_COORDINATOR'];
/** Os nomes das ilhas e dos concelhos do território simulado (mock-api.mjs). */
const PLACES = { santiago: 'Santiago', sal: 'Sal', praia: 'Praia', tarrafal: 'Tarrafal' };
/** Os filiados aprovados: o papel de membro na organização (sem segundo fator). */
const MEMBER_PERMISSIONS = ['proposal:create'];

const BASE = [
  {
    slug: 'demo-partido-e2e',
    kind: 'party',
    name: '[DEMO] Partido E2E',
    acronym: 'DPE',
    description: '[DEMO] Partido fictício dos testes do painel das organizações.',
    accentColor: '#7A3E9D',
    website: null,
    contactEmail: 'partido@e2e.test',
    isDemo: true,
    symbolVersion: null,
    status: 'verified',
    plan: 'free',
    verifiedAt: '2026-12-01T10:00:00.000Z',
    statusReason: null,
    team: [{ email: 'direcao@e2e.test', role: 'ORG_ADMIN' }],
    filiados: ['membro@e2e.test'],
    members: [
      {
        displayName: '[DEMO] Pessoa E2E',
        kind: 'member',
        status: 'pending',
        territory: {
          municipality: {
            id: '00000000-0000-4000-9000-000000000901',
            slug: 'praia',
            name: 'Praia',
          },
          diasporaCountry: null,
        },
        partyDeclarationAt: '2026-12-29T10:00:00.000Z',
      },
      {
        displayName: '[DEMO] Outra Pessoa E2E',
        kind: 'member',
        status: 'pending',
        territory: { municipality: null, diasporaCountry: 'PT' },
        partyDeclarationAt: '2026-12-29T11:00:00.000Z',
      },
      {
        displayName: '[DEMO] Simpatizante E2E',
        kind: 'supporter',
        status: 'approved',
        territory: { municipality: null, diasporaCountry: null },
        partyDeclarationAt: null,
      },
    ],
  },
  {
    // Suspensa, e a conta de teste só tem edição: sem perfil nem equipa, e só de leitura.
    slug: 'demo-associacao-e2e',
    kind: 'association',
    name: '[DEMO] Associação E2E',
    acronym: null,
    description: null,
    accentColor: null,
    website: null,
    contactEmail: null,
    isDemo: true,
    symbolVersion: null,
    status: 'suspended',
    plan: 'free',
    verifiedAt: '2026-11-15T10:00:00.000Z',
    statusReason: '[DEMO] Suspensa nos testes',
    team: [
      { email: 'direcao@e2e.test', role: 'EDITOR' },
      { email: 'outra.direcao@e2e.test', role: 'ORG_ADMIN' },
    ],
  },
];

/** Cópia por sessão: organizações e equipas. */
const copies = new Map();
function stateFor(sessionId) {
  let state = copies.get(sessionId);
  if (!state) {
    state = BASE.map(({ team, members = [], filiados = [], ...org }) => ({
      org: { ...org },
      filiados: filiados.map((email) => accountByEmail(email)?.id).filter(Boolean),
      members: members.map((m) => ({
        ...m,
        userId: randomUUID(),
        requestedAt: '2026-12-29T09:00:00.000Z',
        decidedAt: m.status === 'approved' ? '2026-12-29T09:00:00.000Z' : null,
        decisionNote: null,
        isDemo: true,
      })),
      team: team.map(({ email, role }) => {
        const account = accountByEmail(email);
        return {
          grantId: randomUUID(),
          userId: account?.id ?? randomUUID(),
          displayName: account?.name ?? null,
          role,
          region: null,
          municipality: null,
          grantedAt: '2026-12-01T10:00:00.000Z',
        };
      }),
    }));
    copies.set(sessionId, state);
  }
  return state;
}

function view(entry, user, aal) {
  // Os papéis da equipa pedem o segundo fator: em aal1, ainda não contam. O de membro (dos
  // filiados) conta sempre.
  const roles = [
    ...(aal === 'aal2' ? entry.team.filter((m) => m.userId === user.id).map((m) => m.role) : []),
    ...(entry.filiados.includes(user.id) ? ['MEMBER'] : []),
  ];
  return {
    ...entry.org,
    roles: [...new Set(roles)],
    permissions: [
      ...new Set(
        roles.flatMap((r) => (r === 'MEMBER' ? MEMBER_PERMISSIONS : (ROLE_PERMISSIONS[r] ?? []))),
      ),
    ],
  };
}

const CONTENT_PERMISSION = {
  proposals: { create: 'proposal:create', publish: 'proposal:publish' },
  posts: { create: 'post:create', publish: 'post:publish' },
  documents: { create: 'document:create', publish: 'document:publish' },
};

const COLOR = /^#[0-9A-F]{6}$/;
const clean = (v) => (typeof v === 'string' && v.trim() === '' ? null : v);

export function handleConsole(
  method,
  pathname,
  searchParams,
  headers,
  body,
  raw = Buffer.alloc(0),
) {
  if (!pathname.startsWith('/api/v1/console/')) return undefined;
  const current = sessionOf(headers);
  if (!current) return error(401, 'UNAUTHORIZED');
  const { user, session } = current;
  const state = stateFor(current.id);
  const mine = state.filter(
    (e) => e.team.some((m) => m.userId === user.id) || e.filiados.includes(user.id),
  );

  if (method === 'GET' && pathname === '/api/v1/console/organizations') {
    return {
      status: 200,
      body: {
        data: mine
          .map((e) => view(e, user, session.aal))
          .sort((a, b) => a.name.localeCompare(b.name)),
      },
    };
  }

  // Símbolo (3B.5d): a direção carrega (PNG, JPEG ou WebP, pelo conteúdo) e retira.
  const symbol = pathname.match(/^\/api\/v1\/console\/organizations\/([a-z0-9-]+)\/symbol$/);
  if (symbol) {
    const entry = mine.find((e) => e.org.slug === symbol[1]);
    if (!entry) return error(404, 'NOT_FOUND');
    const org = view(entry, user, session.aal);
    if (method === 'GET') {
      return entry.org.symbolVersion
        ? { status: 200, body: PNG, contentType: 'image/png' }
        : error(404, 'NOT_FOUND');
    }
    if (!org.permissions.includes('organization:manage')) return error(403, 'FORBIDDEN');
    if (entry.org.status !== 'verified') {
      return error(409, 'CONFLICT', [{ path: 'organization', issue: entry.org.status }]);
    }
    if (method === 'POST') {
      if (!raw.includes(PNG_SIGNATURE)) {
        return error(400, 'VALIDATION_ERROR', [{ path: 'file', issue: 'not_image' }]);
      }
      entry.org.symbolVersion = randomUUID();
    } else if (method === 'DELETE') {
      entry.org.symbolVersion = null;
    }
    return { status: 200, body: view(entry, user, session.aal) };
  }

  // Conteúdo (3B.8c-2): a permissão na organização e, nas mudanças, que esteja verificada;
  // publicar e arquivar só com a permissão própria (os filiados só enviam para revisão).
  const content = pathname.match(
    /^\/api\/v1\/console\/organizations\/([a-z0-9-]+)\/cms\/(proposals|posts|documents)(\/.*)?$/,
  );
  if (content) {
    const [, slug, kind, rest = ''] = content;
    const entry = mine.find((e) => e.org.slug === slug);
    if (!entry) return error(404, 'NOT_FOUND');
    const org = view(entry, user, session.aal);
    const perms = CONTENT_PERMISSION[kind];
    if (!org.permissions.includes(perms.create)) {
      return org.roles.length > 0 ? error(403, 'FORBIDDEN') : error(404, 'NOT_FOUND');
    }
    if (method !== 'GET' && entry.org.status !== 'verified') {
      return error(409, 'CONFLICT', [{ path: 'organization', issue: entry.org.status }]);
    }
    const review = ['draft', 'in_review'].includes(body?.to);
    if (rest.endsWith('/transition') && !review && !org.permissions.includes(perms.publish)) {
      return error(403, 'FORBIDDEN');
    }
    const owner = `${current.id}:${slug}`;
    if (method === 'GET' && !rest) {
      const status = searchParams.get('status');
      const data = createdItems(kind, owner).filter((i) => !status || i.status === status);
      return { status: 200, body: { data, nextCursor: null } };
    }
    return handleCmsItem(method, `/api/v1/cms/${kind}${rest}`, body, Buffer.alloc(0), owner);
  }

  // Sondagens, consultas (3B.7b), eventos (3B.8b) e contas (3B.9b): aqui só a permissão na
  // organização (e, nas mudanças, que esteja verificada); as rotas são as de mock-polls.mjs,
  // mock-consultations.mjs, mock-events.mjs e mock-finance.mjs.
  const participation = pathname.match(
    /^\/api\/v1\/console\/organizations\/([a-z0-9-]+)\/(polls|consultations|events|finance)(?:\/|$)/,
  );
  if (participation) {
    const entry = mine.find((e) => e.org.slug === participation[1]);
    const permission = {
      polls: 'poll:manage',
      consultations: 'consultation:manage',
      events: 'event:manage',
      finance: 'finance:manage',
    }[participation[2]];
    if (!entry || !view(entry, user, session.aal).permissions.includes(permission)) {
      return error(404, 'NOT_FOUND');
    }
    if (method !== 'GET' && entry.org.status !== 'verified') {
      return error(409, 'CONFLICT', [{ path: 'organization', issue: entry.org.status }]);
    }
    return undefined;
  }

  // Membros (3B.6a): só com member:manage nesta organização.
  const members = pathname.match(
    /^\/api\/v1\/console\/organizations\/([a-z0-9-]+)\/members(?:\/([0-9a-f-]{36})\/decision)?$/,
  );
  if (members) {
    const entry = mine.find((e) => e.org.slug === members[1]);
    if (!entry) return error(404, 'NOT_FOUND');
    if (!view(entry, user, session.aal).permissions.includes('member:manage')) {
      return error(404, 'NOT_FOUND');
    }
    const [, , userId] = members;
    if (method === 'GET' && !userId) {
      const status = searchParams.get('status') ?? 'pending';
      const kind = searchParams.get('kind') ?? 'member';
      const data = (entry.members ?? []).filter((m) => m.status === status && m.kind === kind);
      return { status: 200, body: { data, nextCursor: null } };
    }
    if (method === 'POST' && userId) {
      const m = (entry.members ?? []).find((x) => x.userId === userId && x.kind === 'member');
      if (!m) return error(404, 'NOT_FOUND');
      if (m.status !== 'pending') return error(409, 'CONFLICT');
      const approve = body.decision === 'approve';
      Object.assign(m, {
        status: approve ? 'approved' : 'rejected',
        decidedAt: new Date().toISOString(),
        decisionNote: approve ? null : (body.note ?? null),
      });
      return { status: 200, body: m };
    }
    return undefined;
  }

  const match = pathname.match(
    /^\/api\/v1\/console\/organizations\/([a-z0-9-]+)(\/team(?:\/([0-9a-f-]{36}))?)?$/,
  );
  if (!match) return undefined;
  const [, slug, team, grantId] = match;
  const entry = mine.find((e) => e.org.slug === slug);
  if (!entry) return error(404, 'NOT_FOUND');
  const org = view(entry, user, session.aal);
  if (org.roles.length === 0) return error(403, 'MFA_REQUIRED');

  if (!team && method === 'GET') return { status: 200, body: org };

  if (!org.permissions.includes('organization:manage')) return error(403, 'FORBIDDEN');
  const writable = entry.org.status === 'verified';
  const readOnly = () =>
    error(409, 'CONFLICT', [{ path: 'organization', issue: entry.org.status }]);

  if (!team && method === 'PATCH') {
    if (!writable) return readOnly();
    const fields = ['acronym', 'description', 'accentColor', 'contactEmail', 'website'];
    const next = {};
    for (const f of fields) if (f in body) next[f] = clean(body[f]);
    if (typeof next.accentColor === 'string') next.accentColor = next.accentColor.toUpperCase();
    if (next.accentColor && !COLOR.test(next.accentColor)) {
      return error(400, 'VALIDATION_ERROR', [{ path: 'body.accentColor', issue: 'invalid' }]);
    }
    Object.assign(entry.org, next);
    return { status: 200, body: view(entry, user, session.aal) };
  }

  if (team && !grantId && method === 'GET') return { status: 200, body: { data: entry.team } };

  if (team && !grantId && method === 'POST') {
    if (!writable) return readOnly();
    if (!TEAM_ROLES.includes(body.role)) {
      return error(400, 'VALIDATION_ERROR', [{ path: 'body.role', issue: 'invalid' }]);
    }
    // A coordenação leva o território (3B.8c-4); o esquema do painel já o valida.
    const territory = {
      region: body.region ? { slug: body.region, name: PLACES[body.region] ?? body.region } : null,
      municipality: body.municipality
        ? { slug: body.municipality, name: PLACES[body.municipality] ?? body.municipality }
        : null,
    };
    const account = accountByEmail(body.email ?? '');
    if (!account) {
      return error(400, 'VALIDATION_ERROR', [{ path: 'body.email', issue: 'no_account' }]);
    }
    const same = (m) =>
      m.userId === account.id &&
      m.role === body.role &&
      m.region?.slug === territory.region?.slug &&
      m.municipality?.slug === territory.municipality?.slug;
    if (entry.team.some(same)) {
      return error(409, 'CONFLICT', [{ path: 'body.role', issue: 'exists' }]);
    }
    const member = {
      grantId: randomUUID(),
      userId: account.id,
      displayName: account.name,
      role: body.role,
      ...territory,
      grantedAt: new Date().toISOString(),
    };
    entry.team.push(member);
    return { status: 201, body: member };
  }

  if (team && grantId && method === 'DELETE') {
    if (!writable) return readOnly();
    const member = entry.team.find((m) => m.grantId === grantId);
    if (!member) return error(404, 'NOT_FOUND');
    const admins = entry.team.filter((m) => m.role === 'ORG_ADMIN').length;
    if (member.role === 'ORG_ADMIN' && admins <= 1) {
      return error(409, 'CONFLICT', [{ path: 'grant', issue: 'last_admin' }]);
    }
    entry.team = entry.team.filter((m) => m !== member);
    return { status: 204, body: null };
  }
  return undefined;
}

// ───────────────────────── Pedido de registo (3B.4b) ─────────────────────────

const slugify = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);

export function handleOrganizationRequests(method, pathname, headers, body) {
  if (!pathname.startsWith('/api/v1/me/organization-requests') || method !== 'POST') {
    return undefined;
  }
  const current = sessionOf(headers);
  if (!current) return error(401, 'UNAUTHORIZED');

  if (pathname === '/api/v1/me/organization-requests/proof') {
    const uploadId = randomUUID();
    return {
      status: 200,
      body: {
        uploadId,
        url: storageUrl(`organization-requests/${uploadId}`),
        contentType: 'application/pdf',
        expiresInSeconds: 300,
      },
    };
  }
  if (pathname !== '/api/v1/me/organization-requests') return undefined;

  const issues = [];
  if (!['party', 'association'].includes(body.kind)) issues.push('kind');
  if (String(body.name ?? '').trim().length < 3) issues.push('name');
  if (!/^\S+@\S+\.\S+$/.test(String(body.contactEmail ?? ''))) issues.push('contactEmail');
  if (String(body.registrationRef ?? '').trim().length < 3) issues.push('registrationRef');
  if (body.declaration !== true) issues.push('declaration');
  if (issues.length) {
    return error(
      400,
      'VALIDATION_ERROR',
      issues.map((f) => ({ path: `body.${f}`, issue: 'invalid' })),
    );
  }
  const bytes = uploadedBytes(`organization-requests/${body.proofUploadId}`);
  if (!bytes) {
    return error(400, 'VALIDATION_ERROR', [
      { path: 'body.proofUploadId', issue: 'upload_missing' },
    ]);
  }
  if (Buffer.from(bytes.subarray(0, 5)).toString('latin1') !== '%PDF-') {
    return error(400, 'VALIDATION_ERROR', [{ path: 'body.proofUploadId', issue: 'not_pdf' }]);
  }
  const state = stateFor(current.id);
  let slug = slugify(body.name) || 'organizacao';
  while (state.some((e) => e.org.slug === slug)) slug = `${slug}-2`;
  state.push({
    org: {
      slug,
      kind: body.kind,
      name: body.name.trim(),
      acronym: clean(body.acronym ?? null),
      description: clean(body.description ?? null),
      accentColor: null,
      website: clean(body.website ?? null),
      contactEmail: body.contactEmail,
      isDemo: true,
      symbolVersion: null,
      status: 'requested',
      plan: 'free',
      verifiedAt: null,
      statusReason: null,
    },
    filiados: [],
    // Quem pede fica na direção.
    team: [
      {
        grantId: randomUUID(),
        userId: current.user.id,
        displayName: current.user.name,
        role: 'ORG_ADMIN',
        region: null,
        municipality: null,
        grantedAt: new Date().toISOString(),
      },
    ],
  });
  return { status: 201, body: { slug, status: 'requested' } };
}

// ───────────────────────── Revisão pela equipa da plataforma (3B.4b) ─────────────────────────

const ADMIN_BASE = [
  {
    slug: 'demo-pedido-e2e',
    kind: 'party',
    name: '[DEMO] Pedido E2E',
    acronym: 'DPD',
    description: '[DEMO] Pedido de registo dos testes do painel da plataforma.',
    accentColor: null,
    website: null,
    contactEmail: 'pedido@e2e.test',
    isDemo: true,
    symbolVersion: null,
    status: 'requested',
    plan: 'free',
    registrationRef: '[DEMO] Acórdão do Tribunal Constitucional, B.O. I Série n.º 1',
    hasProof: true,
    statusReason: null,
    requestedAt: '2026-12-20T10:00:00.000Z',
    verifiedAt: null,
    statusChangedAt: null,
    protected: false,
  },
  {
    slug: 'libertario',
    kind: 'association',
    name: 'Movimento Libertário',
    acronym: null,
    description: null,
    accentColor: null,
    website: null,
    contactEmail: null,
    isDemo: false,
    symbolVersion: null,
    status: 'verified',
    plan: 'free',
    registrationRef: null,
    hasProof: false,
    statusReason: null,
    requestedAt: '2026-12-28T12:00:00.000Z',
    verifiedAt: '2026-12-28T12:00:00.000Z',
    statusChangedAt: null,
    protected: true,
  },
];
const TRANSITIONS = {
  verify: [['requested'], 'verified'],
  reject: [['requested'], 'rejected'],
  suspend: [['verified'], 'suspended'],
  reactivate: [['suspended'], 'verified'],
  archive: [['verified', 'suspended', 'rejected'], 'archived'],
};
const NEEDS_REASON = ['reject', 'suspend', 'archive'];
const adminCopies = new Map();

export function handleAdminOrganizations(method, pathname, searchParams, headers, body) {
  if (!pathname.startsWith('/api/v1/admin/organizations')) return undefined;
  const current = sessionOf(headers);
  if (!current) return error(401, 'UNAUTHORIZED');
  const { user, session } = current;
  if (user.role !== 'ADMIN' || session.aal !== 'aal2') return error(403, 'FORBIDDEN');
  let orgs = adminCopies.get(current.id);
  if (!orgs) {
    orgs = ADMIN_BASE.map((o) => ({ ...o }));
    adminCopies.set(current.id, orgs);
  }

  if (method === 'GET' && pathname === '/api/v1/admin/organizations') {
    const status = searchParams.get('status');
    return { status: 200, body: { data: orgs.filter((o) => !status || o.status === status) } };
  }
  const match = pathname.match(
    /^\/api\/v1\/admin\/organizations\/([a-z0-9-]+)(\/proof|\/decision)?$/,
  );
  if (!match) return undefined;
  const [, slug, sub] = match;
  const org = orgs.find((o) => o.slug === slug);
  if (!org) return error(404, 'NOT_FOUND');

  if (method === 'GET' && !sub) return { status: 200, body: org };
  if (method === 'GET' && sub === '/proof') {
    if (!org.hasProof) return error(404, 'NOT_FOUND');
    return { status: 200, body: { url: storageUrl(`proofs/${slug}.pdf`), expiresInSeconds: 300 } };
  }
  if (method === 'POST' && sub === '/decision') {
    if (org.protected) {
      return error(409, 'CONFLICT', [{ path: 'organization', issue: 'protected' }]);
    }
    const t = TRANSITIONS[body.action];
    if (!t) return error(400, 'VALIDATION_ERROR', [{ path: 'body.action', issue: 'invalid' }]);
    if (NEEDS_REASON.includes(body.action) && !String(body.reason ?? '').trim()) {
      return error(400, 'VALIDATION_ERROR', [{ path: 'body.reason', issue: 'required' }]);
    }
    if (!t[0].includes(org.status)) {
      return error(409, 'CONFLICT', [
        { path: 'body.action', issue: `invalid_transition:${org.status}` },
      ]);
    }
    const now = new Date().toISOString();
    Object.assign(org, {
      status: t[1],
      statusReason: String(body.reason ?? '').trim() || null,
      statusChangedAt: now,
      ...(body.action === 'verify' && { verifiedAt: now }),
    });
    return { status: 200, body: org };
  }
  return undefined;
}

// ───────────────────────── Organizações públicas (3B.5a) ─────────────────────────

/** Só as verificadas, sem pessoas nem o comprovativo (o formato público do contrato). */
const PUBLIC = [
  {
    slug: 'libertario',
    kind: 'association',
    name: 'Movimento Libertário',
    acronym: null,
    description: 'A organização n.º 1 da plataforma.',
    accentColor: null,
    website: null,
    contactEmail: null,
    isDemo: false,
    symbolVersion: null,
  },
  {
    slug: 'demo-associacao-zeta-e2e',
    kind: 'association',
    name: '[DEMO] Associação Zeta E2E',
    acronym: 'AZ',
    description: '[DEMO] Associação fictícia dos testes.',
    accentColor: '#0E7C86',
    website: 'https://zeta.e2e.test',
    contactEmail: 'geral@zeta.e2e.test',
    isDemo: true,
    symbolVersion: null,
  },
  {
    slug: 'demo-associacao-alfa-e2e',
    kind: 'association',
    name: '[DEMO] Associação Alfa E2E',
    acronym: null,
    description: null,
    accentColor: '#FFFF00',
    website: null,
    contactEmail: 'geral@alfa.e2e.test',
    isDemo: true,
    symbolVersion: null,
  },
  {
    slug: 'demo-partido-e2e',
    kind: 'party',
    name: '[DEMO] Partido E2E',
    acronym: 'DPE',
    description: '[DEMO] Partido fictício dos testes.',
    accentColor: '#7A3E9D',
    website: null,
    contactEmail: 'partido@e2e.test',
    isDemo: true,
    symbolVersion: 'e2e1',
  },
];

/** Se a conta é filiada aprovada da organização (vê o conteúdo interno dela, 3B.8d). */
export const isFiliado = (user, slug) =>
  BASE.some(
    (o) => o.slug === slug && (o.filiados ?? []).some((e) => accountByEmail(e)?.id === user?.id),
  );

/** Uma organização pública (verificada), ou undefined (para a ligação de cada pessoa). */
export const publicOrganization = (slug) => PUBLIC.find((o) => o.slug === slug);

export function handlePublicOrganizations(method, pathname, searchParams) {
  if (method !== 'GET' || !pathname.startsWith('/api/v1/organizations')) return undefined;
  if (pathname === '/api/v1/organizations') {
    const kind = searchParams.get('kind');
    const data = PUBLIC.filter((o) => !kind || o.kind === kind).sort((a, b) =>
      a.name.localeCompare(b.name, 'pt'),
    );
    return { status: 200, body: { data } };
  }
  const symbolPath = pathname.match(/^\/api\/v1\/organizations\/([a-z0-9-]+)\/symbol$/);
  if (symbolPath) {
    const org = PUBLIC.find((o) => o.slug === symbolPath[1]);
    return org?.symbolVersion
      ? { status: 200, body: PNG, contentType: 'image/png' }
      : error(404, 'NOT_FOUND');
  }
  const match = pathname.match(/^\/api\/v1\/organizations\/([a-z0-9-]+)$/);
  if (!match) return undefined;
  const org = PUBLIC.find((o) => o.slug === match[1]);
  if (!org) return error(404, 'NOT_FOUND');
  // Todas têm o conteúdo (3B.8c), a agenda, a transparência (3B.9b), sondagens, consultas
  // (3B.7) e adesão (3B.6).
  const sections = [
    'proposals',
    'news',
    'documents',
    'agenda',
    'transparency',
    'polls',
    'consultations',
    'membership',
  ];
  return { status: 200, body: { ...org, sections } };
}
