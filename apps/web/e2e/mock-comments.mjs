/**
 * Comentários e moderação simulados para os E2E (entrega 2.4), com as regras que os
 * ecrãs exercitam: respostas de um nível, apagar os meus, denunciar uma vez (nunca o
 * próprio), ocultar/restaurar/manter e suspender. Auditoria e âmbitos são testados na API.
 */
import { randomUUID } from 'node:crypto';
import { permissionsOf, sessionOf } from './mock-auth.mjs';
import { pushNotification } from './mock-notifications.mjs';

const comments = [];
const reports = [];
/** Contas suspensas nos testes (por id). */
const suspended = new Set();

const fail = (status, code, details = []) => ({
  status,
  body: { error: { code, message: 'x', details, requestId: 'e2e' } },
});

const publicComment = (c, email) => ({
  id: c.id,
  parentId: c.parentId,
  status: c.status,
  body: c.status === 'visible' ? c.body : null,
  author: { displayName: c.authorName },
  createdAt: c.createdAt,
  mine: Boolean(email) && c.authorEmail === email,
});

function moderationItem(c, proposals) {
  const open = reports.filter((r) => r.commentId === c.id && r.status === 'open');
  const categories = {};
  for (const r of open) categories[r.category] = (categories[r.category] ?? 0) + 1;
  const proposal = proposals.find((p) => p.id === c.proposalId);
  return {
    comment: {
      id: c.id,
      body: c.body,
      status: c.status,
      hiddenReason: c.hiddenReason,
      createdAt: c.createdAt,
      isDemo: true,
      author: {
        id: c.authorId,
        displayName: c.authorName,
        status: suspended.has(c.authorId) ? 'suspended' : 'active',
      },
      proposal: proposal ? { slug: proposal.slug, title: proposal.title } : null,
      // Debates da Ágora (2.8): os comentários simulados são só de propostas.
      debate: null,
    },
    reports: { open: open.length, categories, notes: open.map((r) => r.note).filter(Boolean) },
  };
}

export function handleComments(method, pathname, searchParams, headers, body, proposals) {
  const list = /^\/api\/v1\/proposals\/([a-z0-9-]+)\/comments$/.exec(pathname);
  if (list && method === 'GET') {
    const proposal = proposals.find((p) => p.slug === list[1]);
    if (!proposal) return fail(404, 'NOT_FOUND');
    const email = sessionOf(headers)?.user.email ?? null;
    const top = comments.filter((c) => c.proposalId === proposal.id && !c.parentId);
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

  const own = pathname === '/api/v1/me/comments' || pathname.startsWith('/api/v1/me/comments/');
  const report = pathname === '/api/v1/me/reports';
  const moderation = pathname.startsWith('/api/v1/admin/moderation/');
  const users = /^\/api\/v1\/admin\/users\/([0-9a-f-]{36})\/(suspend|reactivate)$/.exec(pathname);
  if (!own && !report && !moderation && !users) return undefined;

  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  const { user, session } = current;

  if (own && method === 'POST') {
    const proposal = proposals.find((p) => p.id === body.proposalId);
    if (!proposal) return fail(404, 'NOT_FOUND');
    const text = String(body.body ?? '').trim();
    if (!text) return fail(400, 'VALIDATION_ERROR', [{ path: 'body.body', issue: 'too_small' }]);
    if (body.parentId) {
      const parent = comments.find((c) => c.id === body.parentId);
      if (!parent || parent.parentId || parent.status !== 'visible') {
        return fail(400, 'VALIDATION_ERROR', [{ path: 'body.parentId', issue: 'invalid' }]);
      }
    }
    const comment = {
      id: randomUUID(),
      proposalId: proposal.id,
      parentId: body.parentId ?? null,
      authorId: user.id,
      authorEmail: user.email,
      authorName: user.name,
      body: text,
      status: 'visible',
      hiddenReason: null,
      createdAt: new Date().toISOString(),
    };
    comments.push(comment);
    // Como a API: quem escreveu o comentário original é notificado (nunca a si próprio).
    const parent = comment.parentId && comments.find((c) => c.id === comment.parentId);
    if (parent && parent.authorEmail !== user.email) {
      pushNotification(parent.authorEmail, 'comment.reply', {
        proposalSlug: proposal.slug,
        proposalTitle: proposal.title,
        actorName: user.name,
      });
    }
    return { status: 201, body: publicComment(comment, user.email) };
  }
  if (own && method === 'DELETE') {
    const id = pathname.split('/').pop();
    const comment = comments.find((c) => c.id === id && c.authorEmail === user.email);
    if (!comment) return fail(404, 'NOT_FOUND');
    Object.assign(comment, { status: 'deleted', body: '' });
    return { status: 204, body: null };
  }
  if (report && method === 'POST') {
    const comment = comments.find((c) => c.id === body.commentId && c.status === 'visible');
    if (!comment) return fail(404, 'NOT_FOUND');
    if (comment.authorEmail === user.email) {
      return fail(400, 'VALIDATION_ERROR', [{ path: 'body.commentId', issue: 'own' }]);
    }
    if (!reports.some((r) => r.commentId === comment.id && r.reporterEmail === user.email)) {
      reports.push({
        commentId: comment.id,
        reporterEmail: user.email,
        category: body.category,
        note: body.note ?? null,
        status: 'open',
      });
    }
    return { status: 202, body: { status: 'received' } };
  }

  const permissions = permissionsOf(user, session);
  const deny = () => fail(403, session.aal === 'aal2' ? 'FORBIDDEN' : 'MFA_REQUIRED');
  if (users && method === 'POST') {
    if (!permissions.includes('user:manage')) return deny();
    if (users[2] === 'suspend') suspended.add(users[1]);
    else suspended.delete(users[1]);
    return { status: 204, body: null };
  }
  if (!permissions.includes('comment:moderate')) return deny();
  if (method === 'GET' && pathname === '/api/v1/admin/moderation/comments') {
    const view = searchParams.get('view') ?? 'reported';
    const items = comments
      .filter((c) =>
        view === 'hidden'
          ? c.status === 'hidden'
          : c.status === 'visible' &&
            reports.some((r) => r.commentId === c.id && r.status === 'open'),
      )
      .reverse()
      .map((c) => moderationItem(c, proposals));
    return { status: 200, body: { data: items, nextCursor: null } };
  }
  const act =
    /^\/api\/v1\/admin\/moderation\/comments\/([0-9a-f-]{36})\/(hide|restore|dismiss)$/.exec(
      pathname,
    );
  if (method === 'POST' && act) {
    const comment = comments.find((c) => c.id === act[1]);
    if (!comment) return fail(404, 'NOT_FOUND');
    const [, , action] = act;
    if ((action === 'restore') !== (comment.status === 'hidden')) return fail(409, 'CONFLICT');
    for (const r of reports.filter((x) => x.commentId === comment.id && x.status === 'open')) {
      if (action !== 'restore') r.status = action === 'hide' ? 'resolved' : 'dismissed';
    }
    if (action === 'hide')
      Object.assign(comment, { status: 'hidden', hiddenReason: body.category });
    if (action === 'restore') Object.assign(comment, { status: 'visible', hiddenReason: null });
    return { status: 200, body: moderationItem(comment, proposals) };
  }
  return undefined;
}
