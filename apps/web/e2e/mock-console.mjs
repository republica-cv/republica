/**
 * Painel das organizações simulado para os E2E (entrega 3B.3b): as organizações onde a
 * conta tem papel, o perfil e a equipa, no formato exato do contrato (ADR-019). Cada sessão
 * muda uma cópia própria: os testes correm em paralelo (computador e telemóvel) e não se
 * cruzam. As regras completas são testadas na API (console.integration.test.ts).
 */
import { randomUUID } from 'node:crypto';
import { accountByEmail, sessionOf } from './mock-auth.mjs';

const error = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

/** Permissões de cada papel dentro de uma organização (só as que o painel usa). */
const ROLE_PERMISSIONS = {
  ORG_ADMIN: ['organization:manage', 'member:manage'],
  EDITOR: ['post:create', 'post:edit', 'document:create', 'document:edit', 'event:manage'],
  FINANCE: ['finance:manage'],
};
const TEAM_ROLES = Object.keys(ROLE_PERMISSIONS);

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
    status: 'verified',
    plan: 'free',
    verifiedAt: '2026-12-01T10:00:00.000Z',
    statusReason: null,
    team: [{ email: 'direcao@e2e.test', role: 'ORG_ADMIN' }],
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
    state = BASE.map(({ team, ...org }) => ({
      org: { ...org },
      team: team.map(({ email, role }) => {
        const account = accountByEmail(email);
        return {
          grantId: randomUUID(),
          userId: account?.id ?? randomUUID(),
          displayName: account?.name ?? null,
          role,
          grantedAt: '2026-12-01T10:00:00.000Z',
        };
      }),
    }));
    copies.set(sessionId, state);
  }
  return state;
}

function view(entry, user, aal) {
  // Os papéis das organizações pedem o segundo fator: em aal1, ainda não contam.
  const roles =
    aal === 'aal2' ? entry.team.filter((m) => m.userId === user.id).map((m) => m.role) : [];
  return {
    ...entry.org,
    roles: [...new Set(roles)],
    permissions: [...new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r] ?? []))],
  };
}

const COLOR = /^#[0-9A-F]{6}$/;
const clean = (v) => (typeof v === 'string' && v.trim() === '' ? null : v);

export function handleConsole(method, pathname, headers, body) {
  if (!pathname.startsWith('/api/v1/console/')) return undefined;
  const current = sessionOf(headers);
  if (!current) return error(401, 'UNAUTHORIZED');
  const { user, session } = current;
  const state = stateFor(current.id);
  const mine = state.filter((e) => e.team.some((m) => m.userId === user.id));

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
    const account = accountByEmail(body.email ?? '');
    if (!account) {
      return error(400, 'VALIDATION_ERROR', [{ path: 'body.email', issue: 'no_account' }]);
    }
    if (entry.team.some((m) => m.userId === account.id && m.role === body.role)) {
      return error(409, 'CONFLICT', [{ path: 'body.role', issue: 'exists' }]);
    }
    const member = {
      grantId: randomUUID(),
      userId: account.id,
      displayName: account.name,
      role: body.role,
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
