/**
 * Sondagens simuladas para os E2E (entrega 2.6b), com as regras da API real: uma resposta
 * por pessoa, só membros, fecho pela hora, resultados só depois de fechar (ou depois de
 * responder, se a sondagem o permitir), gestão com poll:manage e só rascunhos editáveis.
 * Quem respondeu e o que respondeu guardam-se em separado (como na BD).
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';

const DAY = 24 * 60 * 60 * 1000;
const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const iso = (ms) => new Date(ms).toISOString();

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

/** id → sondagem (com `answeredBy`: quem participou, e `counts`: o que se escolheu). */
const polls = new Map();

function add(n, fields, labels, counts = []) {
  const now = Date.now();
  const options = labels.map((label, i) => ({ id: uuid(n * 10 + i), label }));
  polls.set(uuid(n), {
    id: uuid(n),
    description: null,
    status: 'published',
    audience: 'everyone',
    resultsVisibility: 'after_close',
    maxChoices: 1,
    publishedAt: iso(now - 2 * DAY),
    closesAt: iso(now + 30 * DAY),
    createdAt: iso(now - 3 * DAY),
    updatedAt: iso(now - 2 * DAY),
    ...fields,
    options,
    answeredBy: new Set(counts.length ? ['a@x', 'b@x', 'c@x', 'd@x'] : []),
    counts: new Map(options.map((o, i) => [o.id, counts[i] ?? 0])),
  });
}

// Uma por cenário (os testes em paralelo usam contas novas: não se cruzam).
add(95, { question: '[DEMO] Sondagem E2E aberta' }, ['Manhã', 'Tarde', 'Noite']);
add(
  96,
  {
    question: '[DEMO] Sondagem E2E com resultados',
    resultsVisibility: 'after_answer',
    maxChoices: 2,
  },
  ['Propostas', 'Notícias', 'Documentos'],
);
add(97, { question: '[DEMO] Sondagem E2E só para membros', audience: 'members' }, ['Sim', 'Não']);
add(
  98,
  {
    question: '[DEMO] Sondagem E2E fechada',
    publishedAt: iso(Date.now() - 20 * DAY),
    closesAt: iso(Date.now() - 5 * DAY),
  },
  ['Presencial', 'Online', 'Misto'],
  [3, 1, 0],
);
// Fecha entre abrir a página e responder (como uma resposta que chega tarde da fila offline).
add(99, { question: '[DEMO] Sondagem E2E a fechar', closingOnAnswer: true }, ['A', 'B']);

const isClosed = (p) => p.closesAt !== null && new Date(p.closesAt).getTime() <= Date.now();
const results = (p) => ({
  options: p.options.map((o) => ({ optionId: o.id, count: p.counts.get(o.id) ?? 0 })),
});

function present(p, current) {
  const mine = current ? p.answeredBy.has(current.user.email) : false;
  const visible = isClosed(p) || (p.resultsVisibility === 'after_answer' && mine);
  return {
    id: p.id,
    question: p.question,
    description: p.description,
    audience: p.audience,
    resultsVisibility: p.resultsVisibility,
    maxChoices: p.maxChoices,
    options: p.options,
    phase: isClosed(p) ? 'closed' : 'open',
    publishedAt: p.publishedAt,
    closesAt: p.closesAt,
    participants: p.answeredBy.size,
    results: visible ? results(p) : null,
    me: current
      ? {
          participated: mine,
          eligible: p.audience === 'everyone' || current.user.role === 'MEMBER',
        }
      : null,
  };
}

function toAdmin(p) {
  const closed = p.status === 'published' && isClosed(p);
  return {
    id: p.id,
    question: p.question,
    description: p.description,
    status: p.status,
    phase: p.status === 'draft' ? 'draft' : closed ? 'closed' : 'open',
    audience: p.audience,
    resultsVisibility: p.resultsVisibility,
    maxChoices: p.maxChoices,
    options: p.options,
    closesAt: p.closesAt,
    publishedAt: p.publishedAt,
    participants: p.answeredBy.size,
    results: closed ? results(p) : null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

const PUBLIC = new RegExp('^/api/v1/polls(?:/([0-9a-f-]{36}))?' + '$');
const ANSWER = new RegExp('^/api/v1/me/polls/([0-9a-f-]{36})/answer' + '$');
const ADMIN = new RegExp('^/api/v1/admin/polls(?:/([0-9a-f-]{36})(?:/(publish|close))?)?' + '$');

export function handlePolls(method, pathname, searchParams, headers, body) {
  const current = sessionOf(headers);

  let m = PUBLIC.exec(pathname);
  if (m && method === 'GET') {
    const published = [...polls.values()].filter((p) => p.status === 'published');
    if (m[1]) {
      const p = published.find((x) => x.id === m[1]);
      return p ? { status: 200, body: present(p, current) } : fail(404, 'NOT_FOUND');
    }
    const closed = searchParams.get('phase') === 'closed';
    const data = published
      .filter((p) => isClosed(p) === closed)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .map((p) => present(p, current));
    return { status: 200, body: { data, nextCursor: null } };
  }

  m = ANSWER.exec(pathname);
  if (m && method === 'POST') {
    if (!current) return fail(401, 'UNAUTHORIZED');
    const p = polls.get(m[1]);
    if (!p || p.status !== 'published') return fail(404, 'NOT_FOUND');
    if (p.closingOnAnswer) return fail(409, 'CONFLICT', [{ path: 'poll', issue: 'closed' }]);
    if (isClosed(p)) return fail(409, 'CONFLICT', [{ path: 'poll', issue: 'closed' }]);
    if (p.audience === 'members' && current.user.role !== 'MEMBER') {
      return fail(403, 'FORBIDDEN', [{ path: 'poll', issue: 'members_only' }]);
    }
    const ids = body?.optionIds ?? [];
    if (ids.length > p.maxChoices) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'body.optionIds', issue: 'too_many' }]);
    }
    if (ids.length === 0 || !ids.every((id) => p.counts.has(id))) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'body.optionIds', issue: 'invalid' }]);
    }
    if (p.answeredBy.has(current.user.email)) {
      return fail(409, 'CONFLICT', [{ path: 'poll', issue: 'already_answered' }]);
    }
    p.answeredBy.add(current.user.email);
    for (const id of ids) p.counts.set(id, (p.counts.get(id) ?? 0) + 1);
    return { status: 200, body: present(p, current) };
  }

  m = ADMIN.exec(pathname);
  if (!m) return undefined;
  if (!current) return fail(401, 'UNAUTHORIZED');
  if (!permissionsOf(current.user, current.session).includes('poll:manage')) {
    return fail(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  const [, id, command] = m;
  const now = Date.now();

  if (!id && method === 'GET') {
    const phase = searchParams.get('phase');
    const data = [...polls.values()]
      .map(toAdmin)
      .filter((p) => !phase || p.phase === phase)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { status: 200, body: { data, nextCursor: null } };
  }
  if (!id && method === 'POST') {
    const newId = randomUUID();
    polls.set(newId, {
      id: newId,
      question: body.question,
      description: body.description || null,
      status: 'draft',
      audience: body.audience ?? 'everyone',
      resultsVisibility: body.resultsVisibility ?? 'after_close',
      maxChoices: body.maxChoices ?? 1,
      closesAt: body.closesAt ?? null,
      publishedAt: null,
      createdAt: iso(now),
      updatedAt: iso(now),
      options: body.options.map((label) => ({ id: randomUUID(), label })),
      answeredBy: new Set(),
      counts: new Map(),
    });
    const p = polls.get(newId);
    for (const o of p.options) p.counts.set(o.id, 0);
    return { status: 201, body: toAdmin(p) };
  }

  const p = id && polls.get(id);
  if (!p) return fail(404, 'NOT_FOUND');
  const locked = () => fail(409, 'CONFLICT', [{ path: 'poll', issue: 'locked' }]);

  if (!command && method === 'GET') return { status: 200, body: toAdmin(p) };
  if (!command && method === 'PATCH') {
    if (p.status !== 'draft') return locked();
    const { options, description, ...fields } = body;
    Object.assign(p, fields, { updatedAt: iso(now) });
    if (description !== undefined) p.description = description || null;
    if (options) {
      p.options = options.map((label) => ({ id: randomUUID(), label }));
      p.counts = new Map(p.options.map((o) => [o.id, 0]));
    }
    return { status: 200, body: toAdmin(p) };
  }
  if (!command && method === 'DELETE') {
    if (p.status !== 'draft') return locked();
    polls.delete(p.id);
    return { status: 204, body: null };
  }
  if (command === 'publish' && method === 'POST') {
    if (p.status !== 'draft')
      return fail(409, 'CONFLICT', [{ path: 'poll', issue: 'already_published' }]);
    if (!p.closesAt)
      return fail(400, 'VALIDATION_ERROR', [{ path: 'closesAt', issue: 'required' }]);
    const left = new Date(p.closesAt).getTime() - now;
    if (left < 60 * 60 * 1000) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'closesAt', issue: 'too_soon' }]);
    }
    Object.assign(p, { status: 'published', publishedAt: iso(now), updatedAt: iso(now) });
    return { status: 200, body: toAdmin(p) };
  }
  if (command === 'close' && method === 'POST') {
    if (p.status === 'draft') return fail(409, 'CONFLICT', [{ path: 'poll', issue: 'draft' }]);
    if (isClosed(p)) return fail(409, 'CONFLICT', [{ path: 'poll', issue: 'closed' }]);
    Object.assign(p, { closesAt: iso(now), updatedAt: iso(now) });
    return { status: 200, body: toAdmin(p) };
  }
  return undefined;
}
