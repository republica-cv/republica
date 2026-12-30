import type { Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  apiErrorSchema,
  canTransitionProposal,
  cmsIdParamsSchema,
  cmsProposalListQuerySchema,
  cmsProposalSchema,
  cmsProposalSummarySchema,
  pageSchema,
  PUBLIC_PROPOSAL_STATUSES,
  proposalCreateSchema,
  proposalTransitionSchema,
  proposalUpdateSchema,
  type CmsProposal,
  type ProposalStatus,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { assertPublishable, createEditorialPolicy } from '../../../cms/policy.ts';
import { slugify, uniqueSlug } from '../../../cms/slug.ts';
import { afterCursorBy, paginateBy } from '../../../lib/cursor.ts';
import { ApiHttpError } from '../../../lib/errors.ts';
import { requirePrincipal } from '../../../plugins/access-policy.ts';
import { proposalDetailSelect, toProposalDetail, toProposalSummary } from '../mappers.ts';
import { audit, listWhere, sentFields } from './shared.ts';
import { contentSurfaces, withSlug, type ContentContext } from '../../../cms/owner.ts';
import { ensureWritable } from '../../../lib/participation.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
};

const policy = createEditorialPolicy({
  create: 'proposal:create',
  edit: 'proposal:edit',
  readUnpublished: 'proposal:read_unpublished',
  publish: 'proposal:publish',
  archive: 'proposal:archive',
});

const cmsSelect = {
  ...proposalDetailSelect,
  visibility: true,
  createdAt: true,
} as const satisfies Prisma.ProposalSelect;

/** O que as regras precisam de saber sobre a proposta (autor, estado, território). */
const refSelect = {
  id: true,
  authorId: true,
  status: true,
  version: true,
  slug: true,
  locale: true,
  publishedAt: true,
  municipality: { select: { id: true, regionId: true } },
} as const satisfies Prisma.ProposalSelect;
type Ref = Prisma.ProposalGetPayload<{ select: typeof refSelect }>;

const scopeOf = (m: { id: string; regionId: string } | null) =>
  m ? { municipalityId: m.id, regionId: m.regionId } : { municipalityId: null, regionId: null };
const toRef = (row: Ref) => ({
  authorId: row.authorId,
  status: row.status,
  scope: scopeOf(row.municipality),
});

/** Campos guardados em cada versão (proposal_versions.snapshot). */
const snapshotSelect = {
  title: true,
  summary: true,
  problem: true,
  diagnosis: true,
  objective: true,
  solution: true,
  beneficiaries: true,
  sector: true,
  priority: true,
  municipalityId: true,
  estimatedCost: true,
  currency: true,
  fundingSource: true,
  timelineMonths: true,
  indicators: true,
  sources: true,
} as const satisfies Prisma.ProposalSelect;

const isPublicStatus = (s: ProposalStatus) =>
  s !== 'archived' && (PUBLIC_PROPOSAL_STATUSES as readonly string[]).includes(s);

/** Classe da transição para as regras de permissão. */
function transitionKind(from: ProposalStatus, to: ProposalStatus) {
  if (from === 'archived' || to === 'archived') return 'archive' as const;
  if ((from === 'draft' || from === 'in_review') && (to === 'draft' || to === 'in_review')) {
    return 'review' as const;
  }
  return 'publish' as const;
}

export const cmsProposalRoutes: FastifyPluginAsyncZod<{ db: Database; isDemo: boolean }> = async (
  app,
  { db, isDemo },
) => {
  async function load(id: string): Promise<CmsProposal> {
    const row = await db.proposal.findUniqueOrThrow({ where: { id }, select: cmsSelect });
    return {
      ...toProposalDetail(row),
      visibility: row.visibility,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async function findRef(id: string, ctx: ContentContext) {
    const row = await db.proposal.findFirst({
      where: { id, deletedAt: null, organizationId: ctx.organizationId },
      select: refSelect,
    });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  async function resolveMunicipality(slug: string | null) {
    if (slug === null) return null;
    const m = await db.municipality.findUnique({
      where: { slug },
      select: { id: true, regionId: true },
    });
    if (!m)
      throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'municipality', issue: 'unknown' }]);
    return m;
  }

  const slugTaken = (locale: string, exceptId?: string) => async (slug: string) =>
    (await db.proposal.count({
      where: { slug, locale, ...(exceptId && { id: { not: exceptId } }) },
    })) > 0;

  async function snapshot(
    tx: Prisma.TransactionClient,
    id: string,
    version: number,
    p: Principal,
    note?: string,
  ) {
    const data = await tx.proposal.findUniqueOrThrow({ where: { id }, select: snapshotSelect });
    await tx.proposalVersion.create({
      data: {
        proposalId: id,
        version,
        snapshot: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
        changeNote: note ?? null,
        editorId: p.userId,
      },
    });
  }

  /**
   * As mesmas rotas no painel de cada organização (`/console/organizations/:slug/cms/proposals`)
   * e, até o conteúdo passar todo para lá (3B.8c-3), no CMS do painel da plataforma
   * (`/cms/proposals`, o do Movimento Libertário). Cada pedido tem o seu contexto.
   */
  for (const surface of contentSurfaces(db, policy, 'proposal:create', 'proposals')) {
    const { base, access } = surface;
    // ── Listar ──
    app.get(
      `${base}`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Propostas no CMS (as minhas e, com permissão, as de outros autores)',
          querystring: cmsProposalListQuerySchema,
          response: { 200: pageSchema(cmsProposalSummarySchema), ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        const { query } = request;
        const where: Prisma.ProposalWhereInput = {
          deletedAt: null,
          organizationId: ctx.organizationId,
          ...(query.status && { status: query.status }),
          ...(query.locale && { locale: query.locale }),
          AND: [
            listWhere(p, query.mine ? { kind: 'own' } : ctx.policy.listScope(p), (s) => [
              { municipalityId: { in: s.municipalityIds } },
              { municipality: { regionId: { in: s.regionIds } } },
            ]),
            afterCursorBy('updatedAt', query.cursor),
          ],
        };
        const rows = await db.proposal.findMany({
          where,
          select: { ...cmsSelect, updatedAt: true },
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: query.limit + 1,
        });
        const { page, nextCursor } = paginateBy(rows, query.limit, (r) => r.updatedAt);
        return {
          data: page.map((r) => ({
            ...toProposalSummary(r),
            version: r.version,
            updatedAt: r.updatedAt.toISOString(),
          })),
          nextCursor,
        };
      },
    );

    // ── Ver ──
    app.get(
      `${base}/:id`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Proposta no CMS (qualquer estado)',
          params: withSlug(cmsIdParamsSchema),
          response: { 200: cmsProposalSchema, ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        const row = await findRef(request.params.id, ctx);
        ctx.policy.assertCanRead(p, toRef(row));
        return load(row.id);
      },
    );

    // ── Criar ──
    app.post(
      `${base}`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Criar proposta (em rascunho)',
          body: proposalCreateSchema,
          response: { 201: cmsProposalSchema, ...errors },
        },
      },
      async (request, reply) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const { slug: wanted, municipality: municipalitySlug, locale, ...fields } = request.body;
        const municipality = await resolveMunicipality(municipalitySlug);
        // Papéis com âmbito só criam no seu território.
        ctx.policy.assertCanCreate(p, scopeOf(municipality));

        const taken = slugTaken(locale);
        if (wanted && (await taken(wanted))) {
          throw new ApiHttpError('CONFLICT', [{ path: 'slug', issue: 'taken' }]);
        }
        const slug = wanted ?? (await uniqueSlug(slugify(fields.title), taken));

        const id = await db.$transaction(async (tx) => {
          const created = await tx.proposal.create({
            data: {
              ...fields,
              indicators: fields.indicators,
              sources: fields.sources,
              slug,
              locale,
              municipalityId: municipality?.id ?? null,
              authorId: p.userId,
              organizationId: ctx.organizationId,
              status: 'draft',
              isDemo,
            },
            select: { id: true },
          });
          await snapshot(tx, created.id, 1, p);
          await audit(tx, request, p, 'proposal.create', 'proposal', created.id, null, { slug });
          return created.id;
        });
        return reply.status(201).send(await load(id));
      },
    );

    // ── Editar ──
    app.patch(
      `${base}/:id`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Editar proposta (nova versão; CONFLICT se a versão mudou entretanto)',
          params: withSlug(cmsIdParamsSchema),
          body: proposalUpdateSchema,
          response: { 200: cmsProposalSchema, ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const row = await findRef(request.params.id, ctx);
        ctx.policy.assertCanEdit(p, toRef(row));

        const {
          version,
          changeNote,
          slug,
          municipality: municipalitySlug,
          ...fields
        } = request.body;
        if (version !== row.version)
          throw new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);

        const changes: Prisma.ProposalUncheckedUpdateManyInput = sentFields(fields);
        if (municipalitySlug !== undefined) {
          const municipality = await resolveMunicipality(municipalitySlug);
          // Mudar de território exige poder editar também no destino.
          ctx.policy.assertCanEdit(p, { ...toRef(row), scope: scopeOf(municipality) });
          changes.municipalityId = municipality?.id ?? null;
        }
        if (slug !== undefined && slug !== row.slug) {
          // Depois de publicada, o endereço não muda (ligações partilhadas).
          if (row.publishedAt)
            throw new ApiHttpError('CONFLICT', [{ path: 'slug', issue: 'locked' }]);
          if (await slugTaken(row.locale, row.id)(slug)) {
            throw new ApiHttpError('CONFLICT', [{ path: 'slug', issue: 'taken' }]);
          }
          changes.slug = slug;
        }
        const changed = Object.keys(changes);
        if (changed.length === 0) {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: '', issue: 'no_changes' }]);
        }

        await db.$transaction(async (tx) => {
          const updated = await tx.proposal.updateMany({
            where: { id: row.id, version },
            data: { ...changes, version: { increment: 1 } },
          });
          if (updated.count === 0)
            throw new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);
          await snapshot(tx, row.id, version + 1, p, changeNote);
          await audit(
            tx,
            request,
            p,
            'proposal.update',
            'proposal',
            row.id,
            { version },
            {
              version: version + 1,
              fields: changed,
            },
          );
        });
        return load(row.id);
      },
    );

    // ── Mudar de estado ──
    app.post(
      `${base}/:id/transition`,
      {
        config: { access },
        schema: {
          tags: ['cms'],
          summary: 'Mudar o estado (rever, publicar, arquivar…)',
          params: withSlug(cmsIdParamsSchema),
          body: proposalTransitionSchema,
          response: { 200: cmsProposalSchema, ...errors },
        },
      },
      async (request) => {
        const p = requirePrincipal(request);
        const ctx = await surface.context(request);
        ensureWritable(ctx);
        const row = await findRef(request.params.id, ctx);
        const { to, version } = request.body;
        if (!canTransitionProposal(row.status, to)) {
          throw new ApiHttpError('BAD_REQUEST', [
            { path: 'to', issue: `invalid_transition:${row.status}` },
          ]);
        }
        ctx.policy.assertCanTransition(p, toRef(row), transitionKind(row.status, to));
        if (version !== row.version)
          throw new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);

        if (isPublicStatus(to) && !isPublicStatus(row.status)) {
          const full = await db.proposal.findUniqueOrThrow({
            where: { id: row.id },
            select: snapshotSelect,
          });
          assertPublishable({
            summary: full.summary,
            problem: full.problem,
            diagnosis: full.diagnosis,
            objective: full.objective,
            solution: full.solution,
            beneficiaries: full.beneficiaries,
          });
          // Princípio editorial: indicadores sem fonte não são publicados.
          const indicators = full.indicators as unknown[];
          const sources = full.sources as unknown[];
          if (indicators.length > 0 && sources.length === 0) {
            throw new ApiHttpError('VALIDATION_ERROR', [
              { path: 'sources', issue: 'required_for_publication' },
            ]);
          }
        }

        await db.$transaction(async (tx) => {
          const updated = await tx.proposal.updateMany({
            where: { id: row.id, version, status: row.status },
            data: {
              status: to,
              ...(isPublicStatus(to) && !row.publishedAt && { publishedAt: new Date() }),
            },
          });
          if (updated.count === 0)
            throw new ApiHttpError('CONFLICT', [{ path: 'version', issue: 'stale' }]);
          await audit(
            tx,
            request,
            p,
            'proposal.transition',
            'proposal',
            row.id,
            { status: row.status },
            {
              status: to,
            },
          );
        });
        return load(row.id);
      },
    );
  }
};
