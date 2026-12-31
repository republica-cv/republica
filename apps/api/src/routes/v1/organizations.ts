import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  myOrganizationsSchema,
  organizationListQuerySchema,
  organizationListSchema,
  FIRST_ORGANIZATION_ID,
  ORGANIZATION_SECTIONS,
  SHARED_ORGANIZATION_SECTIONS,
  organizationDetailSchema,
  organizationParamsSchema,
  symbolQuerySchema,
  type Organization,
  type OrganizationDetail,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ApiHttpError } from '../../lib/errors.ts';
import { sendSymbol, symbolVersion } from '../../lib/symbol.ts';
import type { FileStore } from '../../storage/file-store.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  404: apiErrorSchema,
  429: apiErrorSchema,
};

/** Só o que é público: nunca pessoas, o comprovativo do registo nem quem verificou. */
const select = {
  slug: true,
  kind: true,
  name: true,
  acronym: true,
  description: true,
  accentColor: true,
  website: true,
  contactEmail: true,
  isDemo: true,
  // Só para a versão do símbolo (3B.5d); a chave do storage nunca sai.
  symbolKey: true,
} as const satisfies Prisma.OrganizationSelect;
type Row = Prisma.OrganizationGetPayload<{ select: typeof select }>;

const toPublic = ({ symbolKey, ...row }: Row): Organization => ({
  ...row,
  symbolVersion: symbolVersion(symbolKey),
});

/**
 * As secções de cada organização: todas as verificadas têm o conteúdo (3B.8c), a agenda
 * (3B.8), sondagens, consultas (3B.7) e adesão (3B.6); a transparência, por agora, só a n.º 1.
 */
const toDetail = ({ id, symbolKey, ...row }: Row & { id: string }): OrganizationDetail => ({
  ...row,
  symbolVersion: symbolVersion(symbolKey),
  sections:
    id === FIRST_ORGANIZATION_ID ? [...ORGANIZATION_SECTIONS] : [...SHARED_ORGANIZATION_SECTIONS],
});

/**
 * Organizações (ADR-019, entrega 3B.1): partidos e associações com bases na plataforma.
 * O público só vê as verificadas, por ordem alfabética e sem destaques (a plataforma é
 * neutra). A própria pessoa vê as organizações a que está ligada; nenhuma organização sabe
 * de que outras alguém é membro.
 */
export const organizationRoutes: FastifyPluginAsyncZod<{
  db: Database;
  fileStore: FileStore | null;
}> = async (app, { db, fileStore }) => {
  app.get(
    '/organizations',
    {
      config: { access: 'public' },
      schema: {
        tags: ['organizações'],
        summary: 'Organizações verificadas (partidos e associações), por ordem alfabética',
        querystring: organizationListQuerySchema,
        response: { 200: organizationListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const rows = await db.organization.findMany({
        where: { status: 'verified', ...(request.query.kind && { kind: request.query.kind }) },
        select,
        orderBy: [{ name: 'asc' }, { slug: 'asc' }],
      });
      reply.header('cache-control', 'public, max-age=60');
      return { data: rows.map(toPublic) };
    },
  );

  app.get(
    '/organizations/:slug',
    {
      config: { access: 'public' },
      schema: {
        tags: ['organizações'],
        summary: 'Uma organização verificada, com as secções públicas que já tem',
        params: organizationParamsSchema,
        response: { 200: organizationDetailSchema, ...errors },
      },
    },
    async (request, reply) => {
      const row = await db.organization.findFirst({
        where: { slug: request.params.slug, status: 'verified' },
        select: { id: true, ...select },
      });
      // Pedidos por verificar, recusados ou suspensos não existem para o público.
      if (!row) throw new ApiHttpError('NOT_FOUND');
      reply.header('cache-control', 'public, max-age=60');
      return toDetail(row);
    },
  );

  app.get(
    '/organizations/:slug/symbol',
    {
      config: { access: 'public' },
      schema: {
        tags: ['organizações'],
        summary: 'O símbolo de uma organização verificada (PNG, JPEG ou WebP)',
        // Imagem (não JSON): sem esquema de resposta; os erros seguem o formato comum.
        params: organizationParamsSchema,
        querystring: symbolQuerySchema,
      },
    },
    async (request, reply) => {
      const row = await db.organization.findFirst({
        where: { slug: request.params.slug, status: 'verified' },
        select: { symbolKey: true },
      });
      return sendSymbol(fileStore, row?.symbolKey ?? null, request.query.v, reply);
    },
  );

  app.get(
    '/me/organizations',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['organizações'],
        summary: 'As minhas organizações (filiado ou simpatizante, pedidos e aprovadas)',
        response: { 200: myOrganizationsSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { userId } = requirePrincipal(request);
      const rows = await db.organizationMember.findMany({
        where: {
          userId,
          status: { in: ['pending', 'approved'] },
          organization: { status: 'verified' },
        },
        select: { kind: true, status: true, organization: { select } },
        orderBy: { organization: { name: 'asc' } },
      });
      reply.header('cache-control', 'private, no-store');
      return {
        data: rows.map((r) => ({
          organization: toPublic(r.organization),
          kind: r.kind,
          status: r.status,
        })),
      };
    },
  );
};
