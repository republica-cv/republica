/**
 * Membros simulados para os E2E (entrega 2.2): as rotas /api/v1/me/membership* e
 * /api/v1/admin/memberships* com as regras que os ecrãs exercitam (pedido, estado,
 * cancelar, acolhimento, listar e decidir). O âmbito territorial e a auditoria são
 * testados na API real. Cada teste usa a sua conta (os pedidos ficam por email).
 *
 * Só nos testes: POST /__e2e/membership/approve { email } aprova o pedido de uma conta.
 */
import { permissionsOf, sessionOf } from './mock-auth.mjs';

const MUNICIPALITIES = {
  praia: { id: '00000000-0000-4000-9000-000000000901', slug: 'praia', name: 'Praia' },
  tarrafal: { id: '00000000-0000-4000-9000-000000000903', slug: 'tarrafal', name: 'Tarrafal' },
  sal: { id: '00000000-0000-4000-9000-000000000902', slug: 'sal', name: 'Sal' },
};
const STEPS = ['welcome', 'profile', 'principles', 'explore'];

/** email → { user, status, municipality, diasporaCountry, requestedAt, decidedAt, decisionNote, onboarding } */
const memberships = new Map();

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});
const now = () => new Date().toISOString();

const mine = (m) => ({
  status: m.status,
  territory: { municipality: m.municipality, diasporaCountry: m.diasporaCountry },
  requestedAt: m.requestedAt,
  decidedAt: m.decidedAt,
  decisionNote: m.status === 'rejected' ? m.decisionNote : null,
  onboarding: m.status === 'approved' ? STEPS.filter((s) => m.onboarding.includes(s)) : [],
});
const forAdmin = (m) => ({
  userId: m.user.id,
  displayName: m.user.name,
  status: m.status,
  territory: { municipality: m.municipality, diasporaCountry: m.diasporaCountry },
  requestedAt: m.requestedAt,
  decidedAt: m.decidedAt,
  decisionNote: m.decisionNote,
  isDemo: true,
});

export function handleMembership(method, pathname, searchParams, headers, body) {
  if (method === 'POST' && pathname === '/__e2e/membership/approve') {
    const m = memberships.get(String(body.email ?? '').toLowerCase());
    if (!m) return fail(404, 'NOT_FOUND');
    Object.assign(m, { status: 'approved', decidedAt: now() });
    return { status: 200, body: mine(m) };
  }
  const own =
    pathname === '/api/v1/me/membership' || pathname === '/api/v1/me/membership/onboarding';
  const admin = pathname.startsWith('/api/v1/admin/memberships');
  if (!own && !admin) return undefined;

  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  const { user, session } = current;

  if (own) {
    const m = memberships.get(user.email);
    if (pathname.endsWith('/onboarding')) {
      if (method !== 'PATCH') return undefined;
      if (!m || m.status !== 'approved') return fail(404, 'NOT_FOUND');
      if (STEPS.includes(body.step) && !m.onboarding.includes(body.step))
        m.onboarding.push(body.step);
      return { status: 200, body: mine(m) };
    }
    if (method === 'GET') return { status: 200, body: { membership: m ? mine(m) : null } };
    if (method === 'DELETE') {
      if (m && ['pending', 'approved'].includes(m.status)) m.status = 'cancelled';
      return { status: 204, body: null };
    }
    if (method === 'POST') {
      if (m && ['pending', 'approved'].includes(m.status)) return fail(409, 'CONFLICT');
      const municipality = body.municipality ? MUNICIPALITIES[body.municipality] : null;
      const country = body.diasporaCountry ? String(body.diasporaCountry).toUpperCase() : null;
      if (
        Boolean(municipality) === Boolean(country) ||
        (body.municipality && !municipality) ||
        body.acceptPrinciples !== true ||
        body.consentData !== true
      ) {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.municipality', issue: 'invalid' }]);
      }
      const fresh = {
        user,
        status: 'pending',
        municipality: municipality ?? null,
        diasporaCountry: country,
        requestedAt: now(),
        decidedAt: null,
        decisionNote: null,
        onboarding: [],
      };
      memberships.set(user.email, fresh);
      return { status: 201, body: mine(fresh) };
    }
    return undefined;
  }

  // Gestão: só com member:manage (como a API real: administração com MFA).
  if (!permissionsOf(user, session).includes('member:manage')) {
    return fail(403, session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  if (method === 'GET' && pathname === '/api/v1/admin/memberships') {
    const status = searchParams.get('status') ?? 'pending';
    const data = [...memberships.values()]
      .filter((m) => m.status === status)
      .reverse()
      .map(forAdmin);
    return { status: 200, body: { data, nextCursor: null } };
  }
  const decision = /^\/api\/v1\/admin\/memberships\/([0-9a-f-]{36})\/decision$/.exec(pathname);
  if (method === 'POST' && decision) {
    const m = [...memberships.values()].find((x) => x.user.id === decision[1]);
    if (!m) return fail(404, 'NOT_FOUND');
    if (m.user.id === user.id) return fail(403, 'FORBIDDEN');
    if (m.status !== 'pending') return fail(409, 'CONFLICT');
    const approve = body.decision === 'approve';
    Object.assign(m, {
      status: approve ? 'approved' : 'rejected',
      decidedAt: now(),
      decisionNote: approve ? null : (body.note ?? null),
    });
    return { status: 200, body: forAdmin(m) };
  }
  return undefined;
}
