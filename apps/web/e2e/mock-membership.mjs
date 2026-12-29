/**
 * Filiados e simpatizantes simulados para os E2E (entregas 2.2 e 3B.6): a minha ligação a
 * cada organização (/api/v1/me/organizations/:slug/link, follow, filiation), a lista das
 * minhas organizações e as rotas antigas do movimento (/api/v1/me/membership*, com o
 * acolhimento), sobre os mesmos dados. A decisão é da direção de cada organização, no
 * painel dela (ver mock-console.mjs). A auditoria e a filiação partidária única na BD são
 * testadas na API real. Cada teste usa a sua conta (as ligações ficam por email).
 *
 * Só nos testes:
 * - POST /__e2e/membership/approve { email, slug? } aprova o pedido de filiação (por defeito,
 *   no Movimento Libertário);
 * - POST /__e2e/membership/party-elsewhere { email } filia a conta noutro partido.
 */
import { sessionOf } from './mock-auth.mjs';
import { publicOrganization } from './mock-console.mjs';

const MUNICIPALITIES = {
  praia: { id: '00000000-0000-4000-9000-000000000901', slug: 'praia', name: 'Praia' },
  tarrafal: { id: '00000000-0000-4000-9000-000000000903', slug: 'tarrafal', name: 'Tarrafal' },
  sal: { id: '00000000-0000-4000-9000-000000000902', slug: 'sal', name: 'Sal' },
};
const STEPS = ['welcome', 'profile', 'principles', 'explore'];
const FIRST = 'libertario';
/** Um partido que não está na lista pública: só para o caso da filiação noutro partido. */
const ELSEWHERE = { slug: 'demo-outro-partido-e2e', kind: 'party' };
const ACTIVE = ['pending', 'approved'];

/** `${email}|${slug}` → { kind, status, municipality, diasporaCountry, requestedAt, decidedAt, decisionNote, onboarding } */
const links = new Map();
const keyOf = (email, slug) => `${email}|${slug}`;

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});
const now = () => new Date().toISOString();

const toLink = (l) => ({
  kind: l.kind,
  status: l.status,
  territory: { municipality: l.municipality, diasporaCountry: l.diasporaCountry },
  requestedAt: l.requestedAt,
  decidedAt: l.decidedAt,
  decisionNote: l.status === 'rejected' ? l.decisionNote : null,
});

/** O formato das rotas antigas do movimento (só os filiados). */
const toMembership = (l) => ({
  ...toLink(l),
  kind: undefined,
  onboarding: l.status === 'approved' ? STEPS.filter((s) => l.onboarding.includes(s)) : [],
});

const orgKind = (slug) => (slug === ELSEWHERE.slug ? 'party' : publicOrganization(slug)?.kind);

/** Pedir a filiação: as mesmas regras da API (território, consentimento, partidos). */
function requestFiliation(email, slug, body) {
  const kind = orgKind(slug);
  const current = links.get(keyOf(email, slug));
  if (current?.kind === 'member' && ACTIVE.includes(current.status)) {
    return fail(409, 'CONFLICT', [{ path: 'link', issue: 'already_member' }]);
  }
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
  if (kind === 'party' && body.partyDeclaration !== true) {
    return fail(400, 'VALIDATION_ERROR', [{ path: 'body.partyDeclaration', issue: 'required' }]);
  }
  // Uma só filiação partidária ativa (art. 14.º): não se diz em que partido.
  if (kind === 'party') {
    for (const [key, l] of links) {
      const [owner, other] = key.split('|');
      if (owner === email && other !== slug && orgKind(other) === 'party') {
        if (l.kind === 'member' && ACTIVE.includes(l.status)) {
          return fail(409, 'CONFLICT', [{ path: 'link', issue: 'party_member_elsewhere' }]);
        }
      }
    }
  }
  const fresh = {
    kind: 'member',
    status: 'pending',
    municipality: municipality ?? null,
    diasporaCountry: country,
    requestedAt: now(),
    decidedAt: null,
    decisionNote: null,
    onboarding: [],
  };
  links.set(keyOf(email, slug), fresh);
  return { status: 201, body: fresh };
}

/** Sair: deixar de seguir ou retirar/deixar a filiação (idempotente). */
function leave(email, slug, kind) {
  const l = links.get(keyOf(email, slug));
  if (l && l.kind === kind && ACTIVE.includes(l.status)) l.status = 'cancelled';
  return { status: 204, body: null };
}

export function handleMembership(method, pathname, searchParams, headers, body) {
  if (method === 'POST' && pathname === '/__e2e/membership/approve') {
    const email = String(body.email ?? '').toLowerCase();
    const l = links.get(keyOf(email, body.slug ?? FIRST));
    if (!l || l.kind !== 'member') return fail(404, 'NOT_FOUND');
    Object.assign(l, { status: 'approved', decidedAt: now() });
    return { status: 200, body: toLink(l) };
  }
  if (method === 'POST' && pathname === '/__e2e/membership/party-elsewhere') {
    const email = String(body.email ?? '').toLowerCase();
    links.set(keyOf(email, ELSEWHERE.slug), {
      kind: 'member',
      status: 'approved',
      municipality: MUNICIPALITIES.praia,
      diasporaCountry: null,
      requestedAt: now(),
      decidedAt: now(),
      decisionNote: null,
      onboarding: [],
    });
    return { status: 200, body: null };
  }

  const legacy =
    pathname === '/api/v1/me/membership' || pathname === '/api/v1/me/membership/onboarding';
  const list = pathname === '/api/v1/me/organizations';
  const own = pathname.match(
    /^\/api\/v1\/me\/organizations\/([a-z0-9-]+)\/(link|follow|filiation)$/,
  );
  if (!legacy && !list && !own) return undefined;

  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  const email = current.user.email;

  // As minhas organizações: só as verificadas, com ligação ativa, por ordem alfabética.
  if (list) {
    if (method !== 'GET') return undefined;
    const data = [];
    for (const [key, l] of links) {
      const [owner, slug] = key.split('|');
      const organization = publicOrganization(slug);
      if (owner !== email || !organization || !ACTIVE.includes(l.status)) continue;
      data.push({ organization, kind: l.kind, status: l.status });
    }
    data.sort((a, b) => a.organization.name.localeCompare(b.organization.name, 'pt'));
    return { status: 200, body: { data } };
  }

  // A minha ligação a uma organização (3B.6).
  if (own) {
    const [, slug, what] = own;
    if (!publicOrganization(slug)) return fail(404, 'NOT_FOUND');
    const l = links.get(keyOf(email, slug));
    if (what === 'link' && method === 'GET') {
      return { status: 200, body: { link: l ? toLink(l) : null } };
    }
    if (what === 'follow' && method === 'PUT') {
      if (body.consentData !== true) {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.consentData', issue: 'invalid' }]);
      }
      if (l && ACTIVE.includes(l.status)) {
        if (l.kind === 'supporter') return { status: 200, body: toLink(l) };
        return fail(409, 'CONFLICT', [{ path: 'link', issue: 'already_member' }]);
      }
      const fresh = {
        kind: 'supporter',
        status: 'approved',
        municipality: null,
        diasporaCountry: null,
        requestedAt: now(),
        decidedAt: now(),
        decisionNote: null,
        onboarding: [],
      };
      links.set(keyOf(email, slug), fresh);
      return { status: 200, body: toLink(fresh) };
    }
    if (what === 'follow' && method === 'DELETE') return leave(email, slug, 'supporter');
    if (what === 'filiation' && method === 'POST') {
      const res = requestFiliation(email, slug, body);
      return res.status === 201 ? { status: 201, body: toLink(res.body) } : res;
    }
    if (what === 'filiation' && method === 'DELETE') return leave(email, slug, 'member');
    return undefined;
  }

  // As rotas antigas do movimento: só a filiação (quem só segue não é membro aqui).
  const found = links.get(keyOf(email, FIRST));
  const m = found?.kind === 'member' ? found : null;
  if (pathname.endsWith('/onboarding')) {
    if (method !== 'PATCH') return undefined;
    if (!m || m.status !== 'approved') return fail(404, 'NOT_FOUND');
    if (STEPS.includes(body.step) && !m.onboarding.includes(body.step))
      m.onboarding.push(body.step);
    return { status: 200, body: toMembership(m) };
  }
  if (method === 'GET') return { status: 200, body: { membership: m ? toMembership(m) : null } };
  if (method === 'DELETE') return leave(email, FIRST, 'member');
  if (method === 'POST') {
    const res = requestFiliation(email, FIRST, body);
    return res.status === 201 ? { status: 201, body: toMembership(res.body) } : res;
  }
  return undefined;
}
