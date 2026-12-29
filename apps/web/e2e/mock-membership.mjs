/**
 * Membros simulados para os E2E (entrega 2.2): as rotas /api/v1/me/membership* com as
 * regras que os ecrãs exercitam (pedido, estado, cancelar e acolhimento). A decisão é da
 * direção do movimento, no painel das organizações (3B.6a; ver mock-console.mjs). O âmbito territorial e a auditoria são
 * testados na API real. Cada teste usa a sua conta (os pedidos ficam por email).
 *
 * Só nos testes: POST /__e2e/membership/approve { email } aprova o pedido de uma conta.
 */
import { sessionOf } from './mock-auth.mjs';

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

export function handleMembership(method, pathname, searchParams, headers, body) {
  if (method === 'POST' && pathname === '/__e2e/membership/approve') {
    const m = memberships.get(String(body.email ?? '').toLowerCase());
    if (!m) return fail(404, 'NOT_FOUND');
    Object.assign(m, { status: 'approved', decidedAt: now() });
    return { status: 200, body: mine(m) };
  }
  const own =
    pathname === '/api/v1/me/membership' || pathname === '/api/v1/me/membership/onboarding';
  if (!own) return undefined;

  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  const { user } = current;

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

  return undefined;
}
