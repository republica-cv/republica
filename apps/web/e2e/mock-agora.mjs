/**
 * Ágora simulada para os E2E (entrega 2.8b): debates (qualquer conta), grupos (só
 * membros criam), apoiar, seguir com aviso dos comentários novos, denunciar e moderar.
 * Os comentários dos debates vivem aqui (os das propostas em mock-comments.mjs). Limites
 * diários, auditoria e regras completas são testados na API.
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';
import { pushNotification } from './mock-notifications.mjs';

const uuid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const NOTE = 'Texto de demonstração para testes E2E.';
const MEMBER = { email: 'membro@e2e.test', name: '[DEMO] Membro E2E', id: uuid(9401) };

const groups = [
  {
    id: uuid(9501),
    slug: 'e2e-grupo-leitura',
    name: '[DEMO] Grupo E2E de leitura',
    description: `[DEMO] Grupo para falar de livros. ${NOTE}`,
    creator: MEMBER,
    status: 'visible',
    hiddenReason: null,
    createdAt: '2026-11-01T10:00:00.000Z',
    members: new Map([[MEMBER.email, 'owner']]),
  },
];
const debates = [
  {
    id: uuid(9601),
    slug: 'e2e-debate-bibliotecas',
    title: '[DEMO] Debate E2E sobre bibliotecas',
    body: `[DEMO] Que atividades gostaria de ver numa biblioteca do bairro? ${NOTE}`,
    author: MEMBER,
    groupId: uuid(9501),
    status: 'visible',
    hiddenReason: null,
    createdAt: '2026-11-02T10:00:00.000Z',
    lastActivityAt: '2026-11-03T10:00:00.000Z',
    endorsers: new Set(),
    followers: new Set([MEMBER.email]),
  },
  {
    id: uuid(9602),
    slug: 'e2e-debate-reunioes',
    title: '[DEMO] Debate E2E sobre reuniões de bairro',
    body: `[DEMO] Que horários ajudam mais pessoas a participar? ${NOTE}`,
    author: { email: 'equipa@e2e.test', name: '[DEMO] Equipa E2E', id: uuid(9402) },
    groupId: null,
    status: 'visible',
    hiddenReason: null,
    createdAt: '2026-11-04T10:00:00.000Z',
    lastActivityAt: '2026-11-04T10:00:00.000Z',
    endorsers: new Set(),
    followers: new Set(),
  },
];
const comments = [];
const reports = [];

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});
const slugify = (text) =>
  `${text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)}-${randomUUID().slice(0, 6)}`;
const textOf = (value) => String(value ?? '').trim();
const visibleGroup = (id) => groups.find((g) => g.id === id && g.status === 'visible');

function debateSummary(d) {
  const group = d.groupId ? visibleGroup(d.groupId) : null;
  return {
    id: d.id,
    slug: d.slug,
    title: d.title,
    excerpt: d.body.slice(0, 280),
    author: { displayName: d.author.name },
    group: group ? { slug: group.slug, name: group.name } : null,
    createdAt: d.createdAt,
    lastActivityAt: d.lastActivityAt,
    commentCount: comments.filter((c) => c.debateId === d.id && c.status === 'visible').length,
    supportCount: d.endorsers.size,
    isDemo: true,
  };
}

function debateDetail(d, email) {
  const visible = d.status === 'visible';
  return {
    ...debateSummary(d),
    excerpt: visible ? debateSummary(d).excerpt : '',
    status: d.status,
    body: visible ? d.body : null,
    hiddenReason: d.status === 'hidden' ? d.hiddenReason : null,
    followerCount: d.followers.size,
    me: email
      ? {
          endorsed: d.endorsers.has(email),
          following: d.followers.has(email),
          mine: d.author.email === email,
        }
      : null,
  };
}

function groupView(g, email) {
  return {
    id: g.id,
    slug: g.slug,
    name: g.name,
    description: g.description,
    creator: { displayName: g.creator.name },
    memberCount: g.members.size,
    debateCount: debates.filter((d) => d.groupId === g.id && d.status === 'visible').length,
    createdAt: g.createdAt,
    isDemo: true,
    me: email ? { member: g.members.has(email), role: g.members.get(email) ?? null } : null,
  };
}

const publicComment = (c, email) => ({
  id: c.id,
  parentId: c.parentId,
  status: c.status,
  body: c.status === 'visible' ? c.body : null,
  author: { displayName: c.authorName },
  createdAt: c.createdAt,
  mine: Boolean(email) && c.authorEmail === email,
});

function reportSummary(match) {
  const open = reports.filter((r) => match(r) && r.status === 'open');
  const categories = {};
  for (const r of open) categories[r.category] = (categories[r.category] ?? 0) + 1;
  return { open: open.length, categories, notes: open.map((r) => r.note).filter(Boolean) };
}
const moderatedAuthor = (a) => ({ id: a.id, displayName: a.name, status: 'active' });
const debateModeration = (d) => ({
  debate: {
    id: d.id,
    slug: d.slug,
    title: d.title,
    body: d.body,
    status: d.status,
    hiddenReason: d.hiddenReason,
    createdAt: d.createdAt,
    isDemo: true,
    author: moderatedAuthor(d.author),
  },
  reports: reportSummary((r) => r.debateId === d.id),
});
const groupModeration = (g) => ({
  group: {
    id: g.id,
    slug: g.slug,
    name: g.name,
    description: g.description,
    status: g.status,
    hiddenReason: g.hiddenReason,
    createdAt: g.createdAt,
    isDemo: true,
    creator: moderatedAuthor(g.creator),
  },
  reports: reportSummary((r) => r.groupId === g.id),
});

/** Rotas públicas da Ágora (com sessão opcional para `me`). */
function handlePublic(method, pathname, searchParams, headers) {
  if (method !== 'GET') return undefined;
  const email = sessionOf(headers)?.user.email ?? null;
  if (pathname === '/api/v1/debates') {
    const groupSlug = searchParams.get('group');
    const group = groupSlug ? groups.find((g) => g.slug === groupSlug) : null;
    const key = searchParams.get('sort') === 'recent' ? 'createdAt' : 'lastActivityAt';
    const limit = Number(searchParams.get('limit') ?? 20);
    const list = debates
      .filter((d) => d.status === 'visible' && (!groupSlug || d.groupId === group?.id))
      .sort((a, b) => b[key].localeCompare(a[key]))
      .slice(0, limit);
    return { status: 200, body: { data: list.map(debateSummary), nextCursor: null } };
  }
  const commentsOf = /^\/api\/v1\/debates\/([a-z0-9-]+)\/comments$/.exec(pathname);
  if (commentsOf) {
    const d = debates.find((x) => x.slug === commentsOf[1] && x.status === 'visible');
    if (!d) return fail(404, 'NOT_FOUND');
    const top = comments.filter((c) => c.debateId === d.id && !c.parentId);
    return {
      status: 200,
      body: {
        data: top.map((c) => ({
          ...publicComment(c, email),
          replies: comments.filter((r) => r.parentId === c.id).map((r) => publicComment(r, email)),
        })),
        nextCursor: null,
      },
    };
  }
  const debate = /^\/api\/v1\/debates\/([a-z0-9-]+)$/.exec(pathname);
  if (debate) {
    const d = debates.find((x) => x.slug === debate[1]);
    return d ? { status: 200, body: debateDetail(d, email) } : fail(404, 'NOT_FOUND');
  }
  if (pathname === '/api/v1/groups') {
    const list = groups.filter((g) => g.status === 'visible').reverse();
    return { status: 200, body: { data: list.map((g) => groupView(g, email)), nextCursor: null } };
  }
  const group = /^\/api\/v1\/groups\/([a-z0-9-]+)$/.exec(pathname);
  if (group) {
    const g = groups.find((x) => x.slug === group[1] && x.status === 'visible');
    return g ? { status: 200, body: groupView(g, email) } : fail(404, 'NOT_FOUND');
  }
  return undefined;
}

export function handleAgora(method, pathname, searchParams, headers, body) {
  const open = handlePublic(method, pathname, searchParams, headers);
  if (open) return open;

  const comment = pathname === '/api/v1/me/comments' && method === 'POST' && body.debateId;
  const report =
    pathname === '/api/v1/me/reports' && method === 'POST' && (body.debateId || body.groupId);
  const mine = /^\/api\/v1\/me\/(debates|groups)(?:\/([0-9a-f-]{36})(\/membership)?)?$/.exec(
    pathname,
  );
  const toggle = /^\/api\/v1\/me\/(endorsements|follows)\/debates\/([0-9a-f-]{36})$/.exec(pathname);
  const moderation =
    /^\/api\/v1\/admin\/moderation\/(debates|groups)(?:\/([0-9a-f-]{36})\/(hide|restore|dismiss))?$/.exec(
      pathname,
    );
  if (!comment && !report && !mine && !toggle && !moderation) return undefined;

  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  const { user, session } = current;
  const email = user.email;

  if (comment) {
    const d = debates.find((x) => x.id === body.debateId && x.status === 'visible');
    if (!d) return fail(404, 'NOT_FOUND');
    const text = textOf(body.body);
    if (!text) return fail(400, 'VALIDATION_ERROR', [{ path: 'body.body', issue: 'too_small' }]);
    const parent = body.parentId ? comments.find((c) => c.id === body.parentId) : null;
    if (body.parentId && (!parent || parent.parentId || parent.debateId !== d.id)) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'body.parentId', issue: 'invalid' }]);
    }
    const created = {
      id: randomUUID(),
      debateId: d.id,
      parentId: parent?.id ?? null,
      authorEmail: email,
      authorName: user.name,
      body: text,
      status: 'visible',
      createdAt: new Date().toISOString(),
    };
    comments.push(created);
    d.lastActivityAt = created.createdAt;
    // Como a API: avisa quem segue, exceto quem comentou e quem já recebe a resposta.
    for (const follower of d.followers) {
      if (follower === email || follower === parent?.authorEmail) continue;
      pushNotification(follower, 'debate.comment', {
        debateSlug: d.slug,
        debateTitle: d.title,
        actorName: user.name,
      });
    }
    return { status: 201, body: publicComment(created, email) };
  }

  if (report) {
    const target = body.debateId
      ? debates.find((d) => d.id === body.debateId && d.status === 'visible')
      : groups.find((g) => g.id === body.groupId && g.status === 'visible');
    if (!target) return fail(404, 'NOT_FOUND');
    const owner = 'author' in target ? target.author : target.creator;
    if (owner.email === email) {
      const path = body.debateId ? 'body.debateId' : 'body.groupId';
      return fail(400, 'VALIDATION_ERROR', [{ path, issue: 'own' }]);
    }
    const key = body.debateId ? 'debateId' : 'groupId';
    if (!reports.some((r) => r[key] === target.id && r.reporterEmail === email)) {
      reports.push({
        [key]: target.id,
        reporterEmail: email,
        category: body.category,
        note: body.note ?? null,
        status: 'open',
      });
    }
    return { status: 202, body: { status: 'received' } };
  }

  if (mine && mine[1] === 'debates') {
    if (method === 'POST' && !mine[2]) {
      const title = textOf(body.title);
      const text = textOf(body.body);
      if (title.length < 3 || !text) {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.title', issue: 'too_small' }]);
      }
      if (body.groupId && !visibleGroup(body.groupId)?.members.has(email)) {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.groupId', issue: 'not_member' }]);
      }
      const now = new Date().toISOString();
      const created = {
        id: randomUUID(),
        slug: slugify(title),
        title,
        body: text,
        author: { email, name: user.name, id: user.id },
        groupId: body.groupId ?? null,
        status: 'visible',
        hiddenReason: null,
        createdAt: now,
        lastActivityAt: now,
        endorsers: new Set(),
        // Quem abre passa a seguir.
        followers: new Set([email]),
      };
      debates.push(created);
      return { status: 201, body: debateDetail(created, email) };
    }
    if (method === 'DELETE' && mine[2]) {
      const d = debates.find((x) => x.id === mine[2] && x.author.email === email);
      if (!d || d.status === 'deleted') return fail(404, 'NOT_FOUND');
      Object.assign(d, { status: 'deleted', body: '' });
      return { status: 204, body: null };
    }
    return undefined;
  }

  if (mine && mine[1] === 'groups') {
    if (method === 'POST' && !mine[2]) {
      if (!['MEMBER', 'ADMIN'].includes(user.role)) return fail(403, 'FORBIDDEN');
      const name = textOf(body.name);
      const description = textOf(body.description);
      if (name.length < 3 || !description) {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.name', issue: 'too_small' }]);
      }
      const created = {
        id: randomUUID(),
        slug: slugify(name),
        name,
        description,
        creator: { email, name: user.name, id: user.id },
        status: 'visible',
        hiddenReason: null,
        createdAt: new Date().toISOString(),
        members: new Map([[email, 'owner']]),
      };
      groups.push(created);
      return { status: 201, body: groupView(created, email) };
    }
    if (mine[2] && mine[3]) {
      const g = visibleGroup(mine[2]);
      if (!g) return fail(404, 'NOT_FOUND');
      if (method === 'PUT' && !g.members.has(email)) g.members.set(email, 'member');
      if (method === 'DELETE') g.members.delete(email);
      return { status: 200, body: groupView(g, email) };
    }
    return undefined;
  }

  if (toggle) {
    const d = debates.find((x) => x.id === toggle[2] && x.status === 'visible');
    if (!d) return fail(404, 'NOT_FOUND');
    const set = toggle[1] === 'endorsements' ? d.endorsers : d.followers;
    if (method === 'PUT') set.add(email);
    else if (method === 'DELETE') set.delete(email);
    else return undefined;
    return toggle[1] === 'endorsements'
      ? { status: 200, body: { endorsed: set.has(email), supportCount: set.size } }
      : { status: 200, body: { following: set.has(email), followerCount: set.size } };
  }

  // Moderação (comment:moderate, com MFA, como na API real).
  if (!permissionsOf(user, session).includes('comment:moderate')) {
    return fail(403, session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  }
  const [, kind, id, action] = moderation;
  const list = kind === 'debates' ? debates : groups;
  const toItem = kind === 'debates' ? debateModeration : groupModeration;
  const reportsOf = (x) =>
    reports.filter((r) => r[kind === 'debates' ? 'debateId' : 'groupId'] === x.id);
  if (method === 'GET' && !id) {
    const view = searchParams.get('view') ?? 'reported';
    const items = list
      .filter((x) =>
        view === 'hidden'
          ? x.status === 'hidden'
          : x.status === 'visible' && reportsOf(x).some((r) => r.status === 'open'),
      )
      .map(toItem);
    return { status: 200, body: { data: items, nextCursor: null } };
  }
  if (method === 'POST' && id) {
    const target = list.find((x) => x.id === id);
    if (!target) return fail(404, 'NOT_FOUND');
    if ((action === 'restore') !== (target.status === 'hidden')) return fail(409, 'CONFLICT');
    for (const r of reportsOf(target).filter((x) => x.status === 'open')) {
      if (action !== 'restore') r.status = action === 'hide' ? 'resolved' : 'dismissed';
    }
    if (action === 'hide') Object.assign(target, { status: 'hidden', hiddenReason: body.category });
    if (action === 'restore') Object.assign(target, { status: 'visible', hiddenReason: null });
    return { status: 200, body: toItem(target) };
  }
  return undefined;
}
