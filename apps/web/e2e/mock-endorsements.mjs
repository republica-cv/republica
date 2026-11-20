/**
 * Apoios simulados para os E2E (entrega 2.3): GET/PUT/DELETE
 * /api/v1/me/endorsements/proposals/:id, por conta. A contagem parte do valor da
 * proposta na API simulada e soma os apoios dados nos testes.
 */
import { sessionOf } from './mock-auth.mjs';

/** proposalId → Set de emails que apoiam (apoios dados nos testes). */
const supporters = new Map();

const fail = (status, code) => ({
  status,
  body: { error: { code, message: 'x', details: [], requestId: 'e2e' } },
});

export function handleEndorsements(method, pathname, headers, proposals) {
  const m = /^\/api\/v1\/me\/endorsements\/proposals\/([0-9a-f-]{36})$/.exec(pathname);
  if (!m) return undefined;
  const current = sessionOf(headers);
  if (!current) return fail(401, 'UNAUTHORIZED');
  const proposal = proposals.find((p) => p.id === m[1]);
  if (!proposal) return fail(404, 'NOT_FOUND');

  const set = supporters.get(proposal.id) ?? new Set();
  supporters.set(proposal.id, set);
  if (method === 'PUT') set.add(current.user.email);
  else if (method === 'DELETE') set.delete(current.user.email);
  else if (method !== 'GET') return undefined;
  return {
    status: 200,
    body: {
      endorsed: set.has(current.user.email),
      supportCount: proposal.supportCount + set.size,
    },
  };
}
