/**
 * Consultas simuladas para os E2E (entrega 2.7b), com as regras da API real: uma
 * participação por pessoa, validação por pergunta, só membros, fecho pela hora, resultados
 * só depois de fechar, gestão com consultation:manage e relatório só depois de fechar.
 * Quem participou e o que respondeu guardam-se em separado (como na BD).
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';
import { publicOrganization } from './mock-console.mjs';

const DAY = 24 * 60 * 60 * 1000;
const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const iso = (ms) => new Date(ms).toISOString();

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

/** Pergunta com opções (ids fixos para os testes). */
function question(id, kind, prompt, options = [], extra = {}) {
  return {
    id,
    kind,
    prompt,
    required: true,
    maxChoices: 1,
    scaleMinLabel: null,
    scaleMaxLabel: null,
    options: options.map((label, i) => ({ id: `${id.slice(0, -2)}${i}${id.slice(-1)}`, label })),
    ...extra,
  };
}

const LIBERTARIO = { slug: 'libertario', name: 'Movimento Libertário' };

const consultations = new Map();
/** As que têm proposta são da organização dona dela (o Movimento Libertário, 3B.7). */
function add(n, fields, questions) {
  const now = Date.now();
  consultations.set(uuid(n), {
    id: uuid(n),
    description: null,
    proposal: null,
    status: 'published',
    organization: fields.proposal ? LIBERTARIO : null,
    audience: 'everyone',
    visibility: 'public',
    scope: 'national',
    territory: null,
    resultsVisibility: 'after_close',
    publishedAt: iso(now - 2 * DAY),
    closesAt: iso(now + 30 * DAY),
    createdAt: iso(now - 3 * DAY),
    updatedAt: iso(now - 2 * DAY),
    ...fields,
    questions,
    answeredBy: new Set(fields.answeredBy ?? []),
    answers: [],
    texts: [],
  });
}

const standard = (base) => [
  question(uuid(base + 1), 'single_choice', '[DEMO] Concorda com a proposta?', [
    'Concordo',
    'Concordo em parte',
    'Não concordo',
  ]),
  question(uuid(base + 2), 'scale', '[DEMO] Que prioridade lhe daria?', [], {
    scaleMinLabel: 'Baixa',
    scaleMaxLabel: 'Alta',
  }),
  question(uuid(base + 3), 'multiple_choice', '[DEMO] O que melhorar?', ['Custo', 'Prazo'], {
    maxChoices: 2,
  }),
  question(uuid(base + 4), 'text', '[DEMO] Comentário', [], { required: false }),
];

// A proposta 2 da API simulada está "Em consulta".
add(
  970,
  {
    title: '[DEMO] Consulta E2E aberta',
    proposal: { id: uuid(2), slug: 'e2e-proposta-2', title: '[DEMO] Proposta E2E 2' },
  },
  standard(9700),
);
// Aberta, da plataforma (sem proposta): a que o painel da plataforma gere.
add(960, { title: '[DEMO] Consulta E2E da plataforma' }, standard(9600));
add(
  980,
  {
    title: '[DEMO] Consulta E2E fechada',
    publishedAt: iso(Date.now() - 20 * DAY),
    closesAt: iso(Date.now() - 5 * DAY),
    answeredBy: ['a@x', 'b@x'],
  },
  standard(9800),
);
{
  // Resultados da fechada: 2 participantes.
  const c = consultations.get(uuid(980));
  const [choice, scale, multi] = c.questions;
  c.answers.push(
    { questionId: choice.id, optionId: choice.options[0].id },
    { questionId: choice.id, optionId: choice.options[1].id },
    { questionId: scale.id, value: 4 },
    { questionId: scale.id, value: 2 },
    { questionId: multi.id, optionId: multi.options[0].id },
  );
  c.texts.push({ questionId: c.questions[3].id, text: '[DEMO] Um comentário anónimo' });
}
add(
  990,
  { title: '[DEMO] Consulta E2E só para membros', audience: 'members', organization: LIBERTARIO },
  standard(9900),
);

const isClosed = (c) => c.closesAt !== null && new Date(c.closesAt).getTime() <= Date.now();

function results(c) {
  return c.questions.map((q) => {
    const mine = c.answers.filter((a) => a.questionId === q.id);
    const texts = c.texts.filter((t) => t.questionId === q.id);
    const scale =
      q.kind === 'scale'
        ? [1, 2, 3, 4, 5].map((value) => ({
            value,
            count: mine.filter((a) => a.value === value).length,
          }))
        : [];
    const total = q.kind === 'text' ? texts.length : mine.length;
    const sum = mine.reduce((s, a) => s + (a.value ?? 0), 0);
    return {
      questionId: q.id,
      answered: q.kind === 'multiple_choice' ? c.answeredBy.size : total,
      options: q.options.map((o) => ({
        optionId: o.id,
        count: mine.filter((a) => a.optionId === o.id).length,
      })),
      scale,
      average: q.kind === 'scale' && total > 0 ? Math.round((sum / total) * 10) / 10 : null,
    };
  });
}

const publicQuestions = (c) => c.questions;

function present(c, current) {
  const mine = current ? c.answeredBy.has(current.user.email) : false;
  const visible = isClosed(c) || (c.resultsVisibility === 'after_answer' && mine);
  const member = current?.user.role === 'MEMBER';
  const eligible = c.audience === 'everyone' || member;
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    proposal: c.proposal ? { slug: c.proposal.slug, title: c.proposal.title } : null,
    organization: c.organization,
    audience: c.audience,
    visibility: c.visibility,
    scope: c.scope,
    territory: c.territory,
    resultsVisibility: c.resultsVisibility,
    questions: publicQuestions(c),
    phase: isClosed(c) ? 'closed' : 'open',
    publishedAt: c.publishedAt,
    closesAt: c.closesAt,
    participants: c.answeredBy.size,
    results: visible ? results(c) : null,
    me: current ? { participated: mine, eligible, reason: eligible ? null : 'members_only' } : null,
  };
}

function toAdmin(c) {
  const closed = c.status === 'published' && isClosed(c);
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    status: c.status,
    phase: c.status === 'draft' ? 'draft' : closed ? 'closed' : 'open',
    proposal: c.proposal,
    audience: c.audience,
    visibility: c.visibility,
    scope: c.scope,
    territory: c.territory,
    resultsVisibility: c.resultsVisibility,
    questions: c.questions,
    closesAt: c.closesAt,
    publishedAt: c.publishedAt,
    participants: c.answeredBy.size,
    results: closed ? results(c) : null,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

/** Questionário vindo do painel → perguntas com ids. */
const fromInput = (questions) =>
  questions.map((q) => ({
    id: randomUUID(),
    kind: q.kind,
    prompt: q.prompt,
    required: q.required ?? true,
    maxChoices: q.kind === 'multiple_choice' ? (q.maxChoices ?? 1) : 1,
    scaleMinLabel: q.kind === 'scale' ? q.scaleMinLabel || null : null,
    scaleMaxLabel: q.kind === 'scale' ? q.scaleMaxLabel || null : null,
    options: (q.options ?? []).map((label) => ({ id: randomUUID(), label })),
  }));

/** Validação mínima do questionário (a completa é testada na API e em @republica/validation). */
function invalidQuestions(questions) {
  if (!Array.isArray(questions) || questions.length === 0)
    return [{ path: 'questions', issue: 'invalid' }];
  return questions.flatMap((q, i) => {
    const choice = q.kind === 'single_choice' || q.kind === 'multiple_choice';
    const n = (q.options ?? []).length;
    return choice && (n < 2 || n > 10)
      ? [{ path: `body.questions.${i}.options`, issue: 'invalid' }]
      : [];
  });
}

const PUBLIC = new RegExp('^/api/v1/consultations(?:/([0-9a-f-]{36}))?' + '$');
const ANSWER = new RegExp('^/api/v1/me/consultations/([0-9a-f-]{36})/answer' + '$');
const ADMIN = new RegExp(
  '^/api/v1/admin/consultations(?:/([0-9a-f-]{36})(?:/(publish|close|report))?)?' + '$',
);
const CONSOLE = new RegExp(
  '^/api/v1/console/organizations/([a-z0-9-]+)/consultations(?:/([0-9a-f-]{36})(?:/(publish|close|report))?)?' +
    '$',
);

/**
 * De quem é a gestão pedida: o painel da plataforma (só as da plataforma, com a permissão
 * dela) ou o de uma organização (a permissão já foi verificada em mock-console.mjs).
 */
function ownerOf(pathname, current, permission) {
  const admin = ADMIN.exec(pathname);
  if (admin) {
    if (!current) return { response: fail(401, 'UNAUTHORIZED') };
    if (!permissionsOf(current.user, current.session).includes(permission)) {
      return {
        response: fail(403, current.session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED'),
      };
    }
    return { owner: null, match: admin };
  }
  const console_ = CONSOLE.exec(pathname);
  if (!console_) return null;
  if (!current) return { response: fail(401, 'UNAUTHORIZED') };
  const [, slug, ...rest] = console_;
  const org = publicOrganization(slug);
  return { owner: { slug, name: org?.name ?? slug }, match: [console_[0], ...rest] };
}
const sameOwner = (item, owner) => (item.organization?.slug ?? null) === (owner?.slug ?? null);

export function handleConsultations(method, pathname, searchParams, headers, body) {
  const current = sessionOf(headers);

  let m = PUBLIC.exec(pathname);
  if (m && method === 'GET') {
    const published = [...consultations.values()].filter((c) => c.status === 'published');
    if (m[1]) {
      const c = published.find((x) => x.id === m[1]);
      return c ? { status: 200, body: present(c, current) } : fail(404, 'NOT_FOUND');
    }
    const closed = searchParams.get('phase') === 'closed';
    const proposalId = searchParams.get('proposalId');
    const owner = searchParams.get('organization');
    // Sem proposta nem organização: só as da plataforma.
    const data = published
      .filter(
        (c) =>
          isClosed(c) === closed &&
          (proposalId ? c.proposal?.id === proposalId : (c.organization?.slug ?? null) === owner),
      )
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .map((c) => present(c, current));
    return { status: 200, body: { data, nextCursor: null } };
  }

  m = ANSWER.exec(pathname);
  if (m && method === 'POST') {
    if (!current) return fail(401, 'UNAUTHORIZED');
    const c = consultations.get(m[1]);
    if (!c || c.status !== 'published') return fail(404, 'NOT_FOUND');
    if (isClosed(c)) return fail(409, 'CONFLICT', [{ path: 'consultation', issue: 'closed' }]);
    if (c.audience === 'members' && current.user.role !== 'MEMBER') {
      return fail(403, 'FORBIDDEN', [{ path: 'consultation', issue: 'members_only' }]);
    }
    const answers = body?.answers ?? [];
    const issues = [];
    const rows = [];
    for (const q of c.questions) {
      const a = answers.find((x) => x.questionId === q.id);
      const path = `body.answers.${q.id}`;
      if (!a) {
        if (q.required) issues.push({ path, issue: 'required' });
        continue;
      }
      if (q.kind === 'scale') rows.push({ questionId: q.id, value: a.value });
      else if (q.kind === 'text') rows.push({ questionId: q.id, text: a.text });
      else if ((a.optionIds ?? []).length > q.maxChoices) issues.push({ path, issue: 'too_many' });
      else for (const optionId of a.optionIds ?? []) rows.push({ questionId: q.id, optionId });
    }
    if (issues.length > 0) return fail(400, 'VALIDATION_ERROR', issues);
    if (c.answeredBy.has(current.user.email)) {
      return fail(409, 'CONFLICT', [{ path: 'consultation', issue: 'already_answered' }]);
    }
    c.answeredBy.add(current.user.email);
    for (const row of rows) {
      if (row.text !== undefined) c.texts.push(row);
      else c.answers.push(row);
    }
    return { status: 200, body: present(c, current) };
  }

  const managed = ownerOf(pathname, current, 'consultation:manage');
  if (!managed) return undefined;
  if (managed.response) return managed.response;
  const { owner } = managed;
  const [, id, command] = managed.match;
  const now = Date.now();

  // Cada painel só vê as do seu dono.
  if (!id && method === 'GET') {
    const phase = searchParams.get('phase');
    const data = [...consultations.values()]
      .filter((c) => sameOwner(c, owner))
      .map(toAdmin)
      .filter((c) => !phase || c.phase === phase)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { status: 200, body: { data, nextCursor: null } };
  }
  if (!id && method === 'POST') {
    const issues = invalidQuestions(body.questions);
    if (issues.length > 0) return fail(400, 'VALIDATION_ERROR', issues);
    const newId = randomUUID();
    consultations.set(newId, {
      id: newId,
      title: body.title,
      description: body.description || null,
      proposal: null,
      status: 'draft',
      organization: owner,
      // As da plataforma são para qualquer conta, públicas e nacionais.
      audience: owner ? (body.audience ?? 'everyone') : 'everyone',
      visibility: owner ? (body.visibility ?? 'public') : 'public',
      scope: owner ? (body.scope ?? 'national') : 'national',
      territory: null,
      resultsVisibility: body.resultsVisibility ?? 'after_close',
      closesAt: body.closesAt ?? null,
      publishedAt: null,
      createdAt: iso(now),
      updatedAt: iso(now),
      questions: fromInput(body.questions),
      answeredBy: new Set(),
      answers: [],
      texts: [],
    });
    return { status: 201, body: toAdmin(consultations.get(newId)) };
  }

  const c = id && consultations.get(id);
  if (!c || !sameOwner(c, owner)) return fail(404, 'NOT_FOUND');
  const locked = () => fail(409, 'CONFLICT', [{ path: 'consultation', issue: 'locked' }]);

  if (!command && method === 'GET') return { status: 200, body: toAdmin(c) };
  if (!command && method === 'PATCH') {
    if (c.status !== 'draft') return locked();
    // Só os campos simples (proposta e território não se simulam aqui).
    const { questions, description } = body;
    const fields = Object.fromEntries(
      (owner
        ? ['title', 'audience', 'visibility', 'scope', 'resultsVisibility', 'closesAt']
        : ['title', 'resultsVisibility', 'closesAt']
      )
        .filter((key) => key in body)
        .map((key) => [key, body[key]]),
    );
    if (questions) {
      const issues = invalidQuestions(questions);
      if (issues.length > 0) return fail(400, 'VALIDATION_ERROR', issues);
      c.questions = fromInput(questions);
    }
    Object.assign(c, fields, { updatedAt: iso(now) });
    if (description !== undefined) c.description = description || null;
    return { status: 200, body: toAdmin(c) };
  }
  if (!command && method === 'DELETE') {
    if (c.status !== 'draft') return locked();
    consultations.delete(c.id);
    return { status: 204, body: null };
  }
  if (command === 'publish' && method === 'POST') {
    if (c.status !== 'draft') {
      return fail(409, 'CONFLICT', [{ path: 'consultation', issue: 'already_published' }]);
    }
    if (!c.closesAt)
      return fail(400, 'VALIDATION_ERROR', [{ path: 'closesAt', issue: 'required' }]);
    if (new Date(c.closesAt).getTime() - now < 60 * 60 * 1000) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'closesAt', issue: 'too_soon' }]);
    }
    Object.assign(c, { status: 'published', publishedAt: iso(now), updatedAt: iso(now) });
    return { status: 200, body: toAdmin(c) };
  }
  if (command === 'close' && method === 'POST') {
    if (c.status === 'draft')
      return fail(409, 'CONFLICT', [{ path: 'consultation', issue: 'draft' }]);
    if (isClosed(c)) return fail(409, 'CONFLICT', [{ path: 'consultation', issue: 'closed' }]);
    Object.assign(c, { closesAt: iso(now), updatedAt: iso(now) });
    return { status: 200, body: toAdmin(c) };
  }
  if (command === 'report' && method === 'GET') {
    if (c.status === 'draft' || !isClosed(c)) {
      return fail(409, 'CONFLICT', [{ path: 'consultation', issue: 'not_closed' }]);
    }
    const textQuestions = c.questions.filter((q) => q.kind === 'text');
    return {
      status: 200,
      body: {
        consultation: toAdmin(c),
        comments: textQuestions.map((q) => ({
          questionId: q.id,
          texts: c.texts.filter((t) => t.questionId === q.id).map((t) => t.text),
        })),
      },
    };
  }
  return undefined;
}
