/**
 * Agenda simulada para os E2E (entrega 2.9b): eventos publicados, cancelados e passados,
 * inscrição com capacidade e público, calendário .ics e gestão no painel (event:manage).
 * O bloqueio da capacidade, a auditoria e os avisos são testados na API.
 *
 * Dono (3B.8a): a plataforma (`organization: null`, para qualquer conta e públicos, no
 * painel da plataforma) ou uma organização. A lista sem `organization` só tem os da
 * plataforma.
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';
import { publicOrganization } from './mock-console.mjs';

const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const HOUR = 60 * 60 * 1000;
const at = (hours) => new Date(Date.now() + hours * HOUR).toISOString();
const NOTE = 'Texto de demonstração para testes E2E.';
const LIBERTARIO = { slug: 'libertario', name: 'Movimento Libertário' };

const base = {
  summary: null,
  description: `[DEMO] ${NOTE}`,
  format: 'in_person',
  timeZone: 'Atlantic/Cape_Verde',
  venue: '[DEMO] Sala de teste',
  address: '[DEMO] Morada fictícia',
  municipality: { slug: 'praia', name: 'Praia' },
  streamUrl: null,
  capacity: null,
  organization: null,
  audience: 'everyone',
  visibility: 'public',
  registrationClosesAt: null,
  status: 'published',
  cancelReason: null,
  cancelledAt: null,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  publishedAt: '2026-11-01T10:00:00.000Z',
  isDemo: true,
};

const events = [
  {
    ...base,
    id: uuid(9701),
    slug: 'e2e-encontro-praia',
    title: '[DEMO] Encontro E2E na Praia',
    summary: '[DEMO] Conversa aberta para testes.',
    startsAt: at(24 * 10),
    endsAt: at(24 * 10 + 2),
    capacity: 50,
    registrants: new Set(),
  },
  {
    ...base,
    id: uuid(9702),
    slug: 'e2e-oficina-membros',
    title: '[DEMO] Oficina E2E só para membros',
    format: 'hybrid',
    streamUrl: 'https://exemplo.invalid/e2e',
    startsAt: at(24 * 12),
    endsAt: at(24 * 12 + 3),
    // Só para os filiados do Movimento Libertário: é dele (3B.8a).
    organization: LIBERTARIO,
    audience: 'members',
    registrants: new Set(),
  },
  {
    ...base,
    id: uuid(9703),
    slug: 'e2e-evento-cancelado',
    title: '[DEMO] Evento E2E cancelado',
    startsAt: at(24 * 14),
    endsAt: at(24 * 14 + 2),
    status: 'cancelled',
    cancelReason: '[DEMO] Mau tempo',
    cancelledAt: '2026-11-20T10:00:00.000Z',
    registrants: new Set(),
  },
  {
    ...base,
    id: uuid(9704),
    slug: 'e2e-assembleia-passada',
    title: '[DEMO] Assembleia E2E passada',
    startsAt: at(-24 * 20),
    endsAt: at(-24 * 20 + 2),
    registrants: new Set(),
  },
];

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

function state(e) {
  const now = Date.now();
  if (e.status === 'cancelled') return 'cancelled';
  if (Date.parse(e.endsAt) <= now) return 'ended';
  if (Date.parse(e.registrationClosesAt ?? e.startsAt) <= now) return 'closed';
  if (e.capacity !== null && e.registrants.size >= e.capacity) return 'full';
  return 'open';
}

/** Campos comuns ao público e ao painel (o contrato de @republica/validation). */
function common(e) {
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    summary: e.summary,
    description: e.description,
    format: e.format,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    timeZone: e.timeZone,
    venue: e.venue,
    address: e.address,
    municipality: e.municipality,
    streamUrl: e.streamUrl,
    capacity: e.capacity,
    registered: e.registrants.size,
    spotsLeft: e.capacity === null ? null : Math.max(0, e.capacity - e.registrants.size),
    organization: e.organization,
    audience: e.audience,
    visibility: e.visibility,
    registrationClosesAt: e.registrationClosesAt,
    registration: state(e),
    cancelReason: e.cancelReason,
    cancelledAt: e.cancelledAt,
    isDemo: e.isDemo,
  };
}

function view(e, user) {
  const reason = user && e.audience === 'members' && user.role === 'USER';
  return {
    ...common(e),
    status: e.status === 'cancelled' ? 'cancelled' : 'published',
    me: user
      ? {
          registered: e.registrants.has(user.email),
          eligible: !reason,
          reason: reason ? 'members_only' : null,
        }
      : null,
  };
}

const adminView = (e) => ({
  ...common(e),
  organization: undefined,
  status: e.status,
  publishedAt: e.publishedAt,
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

const isPublic = (e) => e.status !== 'draft';
const slugify = (text) =>
  `${text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)}-${randomUUID().slice(0, 6)}`;

function ics(e) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    `UID:${e.id}@republica`,
    `SUMMARY:${e.title}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function handleEvents(method, pathname, searchParams, headers, body) {
  const user = sessionOf(headers)?.user ?? null;

  if (method === 'GET' && pathname === '/api/v1/events') {
    const past = searchParams.get('when') === 'past';
    const now = Date.now();
    const limit = Number(searchParams.get('limit') ?? 20);
    // Sem `organization`: só os da plataforma.
    const owner = searchParams.get('organization');
    const list = events
      .filter(
        (e) =>
          isPublic(e) &&
          (e.organization?.slug ?? null) === owner &&
          (past ? Date.parse(e.endsAt) <= now : Date.parse(e.endsAt) > now),
      )
      .sort((a, b) =>
        past ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt),
      )
      .slice(0, limit);
    return { status: 200, body: { data: list.map((e) => view(e, user)), nextCursor: null } };
  }
  const calendar = /^\/api\/v1\/events\/([a-z0-9-]+)\/calendar\.ics$/.exec(pathname);
  if (method === 'GET' && calendar) {
    const e = events.find((x) => x.slug === calendar[1] && isPublic(x));
    return e
      ? { status: 200, body: ics(e), contentType: 'text/calendar; charset=utf-8' }
      : fail(404, 'NOT_FOUND');
  }
  const detail = /^\/api\/v1\/events\/([a-z0-9-]+)$/.exec(pathname);
  if (method === 'GET' && detail) {
    const e = events.find((x) => x.slug === detail[1] && isPublic(x));
    return e ? { status: 200, body: view(e, user) } : fail(404, 'NOT_FOUND');
  }

  const mine = pathname === '/api/v1/me/events';
  const registration = /^\/api\/v1\/me\/events\/([0-9a-f-]{36})\/registration$/.exec(pathname);
  const admin =
    /^\/api\/v1\/admin\/events(?:\/([0-9a-f-]{36})(?:\/(publish|cancel|attendees))?)?$/.exec(
      pathname,
    );
  // No painel de uma organização (3B.8b): a permissão já foi verificada em mock-console.mjs.
  const inConsole =
    /^\/api\/v1\/console\/organizations\/([a-z0-9-]+)\/events(?:\/([0-9a-f-]{36})(?:\/(publish|cancel|attendees))?)?$/.exec(
      pathname,
    );
  if (!mine && !registration && !admin && !inConsole) return undefined;
  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');

  if (mine && method === 'GET') {
    const list = events.filter((e) => isPublic(e) && e.registrants.has(current.user.email));
    return {
      status: 200,
      body: { data: list.map((e) => view(e, current.user)), nextCursor: null },
    };
  }

  if (registration) {
    const e = events.find((x) => x.id === registration[1] && isPublic(x));
    if (!e) return fail(404, 'NOT_FOUND');
    const email = current.user.email;
    if (method === 'PUT' && !e.registrants.has(email)) {
      if (e.audience === 'members' && current.user.role === 'USER') {
        return fail(403, 'FORBIDDEN', [{ path: 'event', issue: 'members_only' }]);
      }
      const s = state(e);
      if (s !== 'open') return fail(409, 'CONFLICT', [{ path: 'event', issue: s }]);
      e.registrants.add(email);
    }
    if (method === 'DELETE') e.registrants.delete(email);
    return {
      status: 200,
      body: {
        registered: e.registrants.has(email),
        registeredCount: e.registrants.size,
        spotsLeft: e.capacity === null ? null : Math.max(0, e.capacity - e.registrants.size),
      },
    };
  }

  // Gestão: no painel da plataforma, só com event:manage (com MFA, como na API real).
  if (admin && !permissionsOf(current.user, current.session).includes('event:manage')) {
    return fail(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  const owner = inConsole
    ? {
        slug: inConsole[1],
        name: publicOrganization(inConsole[1])?.name ?? inConsole[1],
      }
    : null;
  const sameOwner = (e) => (e.organization?.slug ?? null) === (owner?.slug ?? null);
  const [, id, action] = admin ?? [null, inConsole[2], inConsole[3]];
  // O painel da plataforma só vê os da plataforma.
  if (!id && method === 'GET') {
    const status = searchParams.get('status');
    const list = events.filter((e) => sameOwner(e) && (!status || e.status === status)).reverse();
    return { status: 200, body: { data: list.map(adminView), nextCursor: null } };
  }
  if (!id && method === 'POST') {
    const now = new Date().toISOString();
    const e = {
      ...base,
      ...body,
      id: randomUUID(),
      slug: slugify(body.title ?? 'evento'),
      summary: body.summary ?? null,
      description: body.description ?? null,
      venue: body.venue ?? null,
      address: body.address ?? null,
      municipality: body.municipality ? { slug: body.municipality, name: body.municipality } : null,
      streamUrl: body.streamUrl ?? null,
      capacity: body.capacity ?? null,
      registrationClosesAt: body.registrationClosesAt ?? null,
      status: 'draft',
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
      // Os da plataforma são para qualquer conta e públicos.
      organization: owner,
      audience: owner ? (body.audience ?? 'everyone') : 'everyone',
      visibility: owner ? (body.visibility ?? 'public') : 'public',
      registrants: new Set(),
    };
    events.push(e);
    return { status: 201, body: adminView(e) };
  }
  const e = events.find((x) => x.id === id && sameOwner(x));
  if (!e) return fail(404, 'NOT_FOUND');
  if (method === 'GET' && !action) return { status: 200, body: adminView(e) };
  if (method === 'GET' && action === 'attendees') {
    return {
      status: 200,
      body: {
        data: [...e.registrants].map(() => ({
          displayName: '[DEMO] Participante',
          registeredAt: '2026-11-20T10:00:00.000Z',
        })),
        nextCursor: null,
      },
    };
  }
  if (method === 'PATCH') {
    if (e.status === 'cancelled')
      return fail(409, 'CONFLICT', [{ path: 'event', issue: 'cancelled' }]);
    const { municipality, ...rest } = body;
    Object.assign(e, rest, { updatedAt: new Date().toISOString() });
    if (municipality !== undefined) {
      e.municipality = municipality ? { slug: municipality, name: municipality } : null;
    }
    return { status: 200, body: adminView(e) };
  }
  if (method === 'POST' && action === 'publish') {
    if (e.status !== 'draft')
      return fail(409, 'CONFLICT', [{ path: 'event', issue: 'already_published' }]);
    if (Date.parse(e.startsAt) <= Date.now()) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'startsAt', issue: 'past' }]);
    }
    Object.assign(e, { status: 'published', publishedAt: new Date().toISOString() });
    return { status: 200, body: adminView(e) };
  }
  if (method === 'POST' && action === 'cancel') {
    if (e.status !== 'published')
      return fail(409, 'CONFLICT', [{ path: 'event', issue: e.status }]);
    Object.assign(e, {
      status: 'cancelled',
      cancelReason: body.reason,
      cancelledAt: new Date().toISOString(),
    });
    return { status: 200, body: adminView(e) };
  }
  if (method === 'DELETE' && !action) {
    if (e.status !== 'draft') return fail(409, 'CONFLICT', [{ path: 'event', issue: 'locked' }]);
    events.splice(events.indexOf(e), 1);
    return { status: 204, body: null };
  }
  return undefined;
}
