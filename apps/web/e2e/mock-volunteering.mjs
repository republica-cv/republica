/**
 * Voluntariado simulado para os E2E (entrega 2.10b): perfil por conta, oportunidades,
 * sugestões (área + concelho), candidaturas com consentimento e gestão no painel
 * (volunteer:manage). O âmbito territorial, a auditoria e o matching completo são
 * testados na API.
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';

const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const NOTE = 'Texto de demonstração para testes E2E.';

const opportunities = [
  {
    id: uuid(9801),
    slug: 'e2e-fotografia-praia',
    title: '[DEMO] Fotografia E2E na Praia',
    description: `[DEMO] Fotografar encontros. ${NOTE}`,
    areas: ['communication', 'audiovisual'],
    skills: ['fotografia'],
    availability: ['weekend'],
    remote: false,
    municipality: { slug: 'praia', name: 'Praia' },
    spots: 3,
    startsOn: null,
    endsOn: null,
    status: 'open',
    notifiedAt: null,
    publishedAt: '2026-11-01T10:00:00.000Z',
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
  },
  {
    id: uuid(9802),
    slug: 'e2e-traducao-distancia',
    title: '[DEMO] Tradução E2E à distância',
    description: `[DEMO] Traduzir textos curtos. ${NOTE}`,
    areas: ['translation'],
    skills: ['inglês'],
    availability: [],
    remote: true,
    municipality: null,
    spots: null,
    startsOn: null,
    endsOn: null,
    status: 'open',
    notifiedAt: null,
    publishedAt: '2026-11-02T10:00:00.000Z',
    createdAt: '2026-11-02T10:00:00.000Z',
    updatedAt: '2026-11-02T10:00:00.000Z',
  },
];
/** email → perfil; candidaturas { id, opportunityId, email, name, message, status }. */
const profiles = new Map();
const applications = [];

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

function base(o) {
  return {
    id: o.id,
    slug: o.slug,
    title: o.title,
    description: o.description,
    areas: o.areas,
    skills: o.skills,
    availability: o.availability,
    remote: o.remote,
    municipality: o.municipality,
    spots: o.spots,
    startsOn: o.startsOn,
    endsOn: o.endsOn,
    isDemo: true,
  };
}
const view = (o, email) => ({
  ...base(o),
  status: o.status === 'closed' ? 'closed' : 'open',
  publishedAt: o.publishedAt ?? o.createdAt,
  me: email
    ? {
        status:
          applications.find((a) => a.opportunityId === o.id && a.email === email)?.status ?? null,
      }
    : null,
});
const adminView = (o) => {
  const mine = applications.filter((a) => a.opportunityId === o.id);
  const count = (s) => mine.filter((a) => a.status === s).length;
  return {
    ...base(o),
    status: o.status,
    applications: {
      pending: count('pending'),
      accepted: count('accepted'),
      declined: count('declined'),
    },
    notifiedAt: o.notifiedAt,
    publishedAt: o.publishedAt,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
};
const isPublic = (o) => o.status !== 'draft';
const slugify = (text) =>
  `${text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)}-${randomUUID().slice(0, 6)}`;

/** Sugestões: área em comum e mesmo concelho (ou à distância). */
function matches(profile) {
  return opportunities
    .filter((o) => o.status === 'open')
    .map((o) => {
      const areas = o.areas.filter((a) => profile.areas.includes(a));
      const sameMunicipality = o.municipality && o.municipality.slug === profile.municipality?.slug;
      const remote = o.remote && profile.remote;
      if (areas.length === 0 || (o.municipality && !sameMunicipality && !remote)) return null;
      return {
        o,
        reasons: {
          areas,
          skills: [],
          availability: o.availability.filter((a) => profile.availability.includes(a)),
          place: sameMunicipality ? 'same_municipality' : remote ? 'remote' : null,
        },
      };
    })
    .filter(Boolean);
}

export function handleVolunteering(method, pathname, searchParams, headers, body) {
  const current = sessionOf(headers);
  const email = current?.user.email ?? null;

  if (method === 'GET' && pathname === '/api/v1/volunteering/opportunities') {
    const list = opportunities.filter((o) => o.status === 'open');
    return { status: 200, body: { data: list.map((o) => view(o, email)), nextCursor: null } };
  }
  const detail = /^\/api\/v1\/volunteering\/opportunities\/([a-z0-9-]+)$/.exec(pathname);
  if (method === 'GET' && detail) {
    const o = opportunities.find((x) => x.slug === detail[1] && isPublic(x));
    return o ? { status: 200, body: view(o, email) } : fail(404, 'NOT_FOUND');
  }

  const me = pathname.startsWith('/api/v1/me/volunteer');
  const admin =
    /^\/api\/v1\/admin\/volunteering\/(opportunities|applications)(?:\/([0-9a-f-]{36})(?:\/([a-z-]+))?)?$/.exec(
      pathname,
    );
  if (!me && !admin) return undefined;
  if (!current) return fail(401, 'UNAUTHORIZED');

  if (pathname === '/api/v1/me/volunteer') {
    if (method === 'GET') return { status: 200, body: { profile: profiles.get(email) ?? null } };
    if (method === 'DELETE') {
      profiles.delete(email);
      return { status: 204, body: null };
    }
    if (method === 'PUT') {
      if (!body.areas?.length || !body.availability?.length) {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.areas', issue: 'too_small' }]);
      }
      const profile = {
        areas: body.areas,
        skills: body.skills ?? [],
        availability: body.availability,
        remote: body.remote ?? false,
        municipality: body.municipality
          ? {
              slug: body.municipality,
              name: body.municipality === 'praia' ? 'Praia' : body.municipality,
            }
          : null,
        diasporaCountry: body.diasporaCountry ?? null,
        note: body.note ?? null,
        suggestions: body.suggestions ?? true,
        updatedAt: new Date().toISOString(),
      };
      profiles.set(email, profile);
      return { status: 200, body: { profile } };
    }
  }
  if (method === 'GET' && pathname === '/api/v1/me/volunteer/matches') {
    const profile = profiles.get(email);
    const list = profile ? matches(profile) : [];
    return {
      status: 200,
      body: {
        data: list
          .filter(
            ({ o }) => !applications.some((a) => a.opportunityId === o.id && a.email === email),
          )
          .map(({ o, reasons }) => ({ opportunity: view(o, email), score: 3, reasons })),
      },
    };
  }
  if (pathname === '/api/v1/me/volunteer/applications') {
    if (method === 'GET') {
      const mine = applications.filter((a) => a.email === email);
      return {
        status: 200,
        body: {
          data: mine.map((a) => {
            const o = opportunities.find((x) => x.id === a.opportunityId);
            return {
              opportunity: {
                id: o.id,
                slug: o.slug,
                title: o.title,
                status: o.status === 'closed' ? 'closed' : 'open',
              },
              status: a.status,
              message: a.message,
              createdAt: a.createdAt,
              decidedAt: null,
            };
          }),
        },
      };
    }
    if (method === 'POST') {
      if (body.consent !== true) {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.consent', issue: 'invalid' }]);
      }
      const o = opportunities.find((x) => x.id === body.opportunityId && isPublic(x));
      if (!o) return fail(404, 'NOT_FOUND');
      if (o.status !== 'open')
        return fail(409, 'CONFLICT', [{ path: 'opportunity', issue: 'closed' }]);
      if (applications.some((a) => a.opportunityId === o.id && a.email === email)) {
        return fail(409, 'CONFLICT', [{ path: 'opportunity', issue: 'already_applied' }]);
      }
      const a = {
        id: randomUUID(),
        opportunityId: o.id,
        email,
        name: current.user.name,
        municipality: profiles.get(email)?.municipality?.name ?? null,
        message: body.message ?? null,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      applications.push(a);
      return {
        status: 201,
        body: {
          opportunity: { id: o.id, slug: o.slug, title: o.title, status: 'open' },
          status: 'pending',
          message: a.message,
          createdAt: a.createdAt,
          decidedAt: null,
        },
      };
    }
  }
  const withdraw = /^\/api\/v1\/me\/volunteer\/applications\/([0-9a-f-]{36})$/.exec(pathname);
  if (method === 'DELETE' && withdraw) {
    const i = applications.findIndex((a) => a.opportunityId === withdraw[1] && a.email === email);
    if (i >= 0) applications.splice(i, 1);
    return { status: 204, body: null };
  }
  if (!admin) return undefined;

  // Gestão: só com volunteer:manage (com MFA, como na API real).
  if (!permissionsOf(current.user, current.session).includes('volunteer:manage')) {
    return fail(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  const [, kind, id, action] = admin;
  if (kind === 'applications' && method === 'POST' && id) {
    const a = applications.find((x) => x.id === id);
    if (!a) return fail(404, 'NOT_FOUND');
    a.status = action === 'accept' ? 'accepted' : 'declined';
    return { status: 204, body: null };
  }
  if (!id && method === 'GET') {
    const status = searchParams.get('status');
    const list = opportunities.filter((o) => !status || o.status === status).reverse();
    return { status: 200, body: { data: list.map(adminView), nextCursor: null } };
  }
  if (!id && method === 'POST') {
    const now = new Date().toISOString();
    const o = {
      id: randomUUID(),
      slug: slugify(body.title ?? 'oportunidade'),
      title: body.title,
      description: body.description,
      areas: body.areas ?? [],
      skills: body.skills ?? [],
      availability: body.availability ?? [],
      remote: body.remote ?? false,
      municipality: body.municipality ? { slug: body.municipality, name: body.municipality } : null,
      spots: body.spots ?? null,
      startsOn: body.startsOn ?? null,
      endsOn: body.endsOn ?? null,
      status: 'draft',
      notifiedAt: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    opportunities.push(o);
    return { status: 201, body: adminView(o) };
  }
  const o = opportunities.find((x) => x.id === id);
  if (!o) return fail(404, 'NOT_FOUND');
  if (method === 'GET' && !action) return { status: 200, body: adminView(o) };
  if (method === 'GET' && action === 'applications') {
    return {
      status: 200,
      body: {
        data: applications
          .filter((a) => a.opportunityId === o.id)
          .map((a) => ({
            id: a.id,
            displayName: a.name,
            email: a.email,
            municipality: a.municipality,
            diasporaCountry: null,
            message: a.message,
            status: a.status,
            createdAt: a.createdAt,
            decidedAt: null,
          })),
      },
    };
  }
  if (method === 'PATCH') {
    const { municipality, ...rest } = body;
    Object.assign(o, rest, { updatedAt: new Date().toISOString() });
    if (municipality !== undefined) {
      o.municipality = municipality ? { slug: municipality, name: municipality } : null;
    }
    return { status: 200, body: adminView(o) };
  }
  if (method === 'POST' && action === 'open') {
    Object.assign(o, { status: 'open', publishedAt: o.publishedAt ?? new Date().toISOString() });
    return { status: 200, body: adminView(o) };
  }
  if (method === 'POST' && action === 'close') {
    o.status = 'closed';
    return { status: 200, body: adminView(o) };
  }
  if (method === 'POST' && action === 'notify-matches') {
    if (o.notifiedAt)
      return fail(409, 'CONFLICT', [{ path: 'opportunity', issue: 'already_notified' }]);
    o.notifiedAt = new Date().toISOString();
    const notified = [...profiles.values()].filter(
      (p) => p.suggestions && o.areas.some((a) => p.areas.includes(a)),
    ).length;
    return { status: 200, body: { notified } };
  }
  if (method === 'DELETE' && !action) {
    if (o.status !== 'draft')
      return fail(409, 'CONFLICT', [{ path: 'opportunity', issue: 'locked' }]);
    opportunities.splice(opportunities.indexOf(o), 1);
    return { status: 204, body: null };
  }
  return undefined;
}
