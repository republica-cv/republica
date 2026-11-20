import type { Database } from '@republica/database';
import {
  apiErrorSchema,
  endorsementStateSchema,
  idParamsSchema,
  PUBLIC_PROPOSAL_STATUSES,
  type EndorsementState,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ApiHttpError } from '../../lib/errors.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  429: apiErrorSchema,
};

/**
 * Apoios (nível 1 de voto, docs/voting.md, entrega 2.3). Um por pessoa e por proposta
 * pública; apoiar e retirar são idempotentes. Só a contagem é pública: se apoiei ou não,
 * só eu vejo (não há auditoria nem lista de quem apoiou). Propostas que não são públicas
 * dão 404 (não se revela que existem).
 */
export const endorsementRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  async function assertPublic(id: string) {
    const proposal = await db.proposal.findFirst({
      where: {
        id,
        visibility: 'public',
        deletedAt: null,
        publishedAt: { not: null },
        status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
      },
      select: { id: true },
    });
    if (!proposal) throw new ApiHttpError('NOT_FOUND');
  }

  async function stateOf(userId: string, proposalId: string): Promise<EndorsementState> {
    const [mine, supportCount] = await Promise.all([
      db.endorsement.findUnique({
        where: { userId_proposalId: { userId, proposalId } },
        select: { id: true },
      }),
      db.endorsement.count({ where: { proposalId } }),
    ]);
    return { endorsed: mine !== null, supportCount };
  }

  const schema = (summary: string) => ({
    tags: ['apoios'],
    summary,
    params: idParamsSchema,
    response: { 200: endorsementStateSchema, ...errors },
  });

  app.get(
    '/me/endorsements/proposals/:id',
    {
      config: { access: { permission: 'self:read' } },
      schema: schema('Se apoio esta proposta, e quantos apoios tem'),
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      await assertPublic(request.params.id);
      reply.header('cache-control', 'private, no-store');
      return stateOf(userId, request.params.id);
    },
  );

  app.put(
    '/me/endorsements/proposals/:id',
    {
      config: { access: { permission: 'self:update' } },
      schema: schema('Apoiar uma proposta pública (idempotente)'),
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      const proposalId = request.params.id;
      await assertPublic(proposalId);
      await db.endorsement.upsert({
        where: { userId_proposalId: { userId, proposalId } },
        create: { userId, proposalId },
        update: {},
      });
      return stateOf(userId, proposalId);
    },
  );

  app.delete(
    '/me/endorsements/proposals/:id',
    {
      config: { access: { permission: 'self:update' } },
      schema: schema('Retirar o apoio (idempotente)'),
    },
    async (request) => {
      const { userId } = requirePrincipal(request);
      const proposalId = request.params.id;
      await assertPublic(proposalId);
      await db.endorsement.deleteMany({ where: { userId, proposalId } });
      return stateOf(userId, proposalId);
    },
  );
};
