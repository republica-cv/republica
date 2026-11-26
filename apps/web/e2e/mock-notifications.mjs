/**
 * Notificações simuladas para os E2E (entrega 2.5): por conta, com preferências por
 * categoria (segurança sempre ligada). Os eventos vêm dos outros mocks (ex.: uma resposta
 * em mock-comments.mjs chama `pushNotification`).
 */
import { randomUUID } from 'node:crypto';
import { sessionOf } from './mock-auth.mjs';

const CATEGORY = {
  'comment.reply': 'replies',
  'membership.approved': 'membership',
  'membership.rejected': 'membership',
  'comment.hidden': 'moderation',
  'comment.restored': 'moderation',
  'account.suspended': 'security',
  'account.reactivated': 'security',
  'debate.comment': 'following',
  'debate.hidden': 'moderation',
  'debate.restored': 'moderation',
  'group.hidden': 'moderation',
  'group.restored': 'moderation',
};
const DEFAULTS = {
  replies: { inApp: true, email: false },
  membership: { inApp: true, email: true },
  moderation: { inApp: true, email: true },
  security: { inApp: true, email: true },
  following: { inApp: true, email: false },
};

/** email → notificações (mais recentes no fim); email → preferências guardadas. */
const byUser = new Map();
const prefsByUser = new Map();

const prefsOf = (email) =>
  Object.keys(DEFAULTS).map((category) => {
    if (category === 'security') return { category, inApp: true, email: true, locked: true };
    const saved = prefsByUser.get(email)?.[category];
    return { category, ...(saved ?? DEFAULTS[category]), locked: false };
  });

export function pushNotification(email, type, data) {
  const category = CATEGORY[type];
  if (!prefsOf(email).find((p) => p.category === category)?.inApp) return;
  const list = byUser.get(email) ?? [];
  byUser.set(email, list);
  list.push({
    id: randomUUID(),
    category,
    type,
    data,
    readAt: null,
    createdAt: new Date().toISOString(),
  });
}

const fail = (status, code) => ({
  status,
  body: { error: { code, message: 'x', details: [], requestId: 'e2e' } },
});

export function handleNotifications(method, pathname, searchParams, headers, body) {
  const own = pathname.startsWith('/api/v1/me/notification');
  if (!own) return undefined;
  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  const email = current.user.email;
  const list = byUser.get(email) ?? [];

  if (method === 'GET' && pathname === '/api/v1/me/notifications') {
    const unread = searchParams.get('unread') === 'true';
    const data = [...list].reverse().filter((n) => !unread || !n.readAt);
    return { status: 200, body: { data, nextCursor: null } };
  }
  if (method === 'GET' && pathname === '/api/v1/me/notifications/unread-count') {
    return { status: 200, body: { count: list.filter((n) => !n.readAt).length } };
  }
  if (method === 'POST' && pathname === '/api/v1/me/notifications/read') {
    const now = new Date().toISOString();
    for (const n of list) if (!n.readAt && (body.all || body.ids?.includes(n.id))) n.readAt = now;
    return { status: 204, body: null };
  }
  if (pathname === '/api/v1/me/notification-preferences') {
    if (method === 'PUT') {
      const saved = prefsByUser.get(email) ?? {};
      for (const c of body.data ?? []) {
        if (c.category === 'security' || !DEFAULTS[c.category]) continue;
        const now = prefsOf(email).find((p) => p.category === c.category);
        saved[c.category] = { inApp: c.inApp ?? now.inApp, email: c.email ?? now.email };
      }
      prefsByUser.set(email, saved);
    }
    if (method === 'GET' || method === 'PUT')
      return { status: 200, body: { data: prefsOf(email) } };
  }
  return undefined;
}
