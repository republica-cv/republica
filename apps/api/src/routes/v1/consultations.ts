import type { Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  adminConsultationListQuerySchema,
  adminConsultationPageSchema,
  adminConsultationSchema,
  apiErrorSchema,
  CONSULTATION_SCALE,
  consultationAnswerSchema,
  consultationCreateSchema,
  consultationListQuerySchema,
  consultationPageSchema,
  consultationReportSchema,
  consultationSchema,
  consultationUpdateSchema,
  idParamsSchema,
  POLL_MAX_DURATION_MS,
  POLL_MIN_DURATION_MS,
  PUBLIC_PROPOSAL_STATUSES,
  type AdminConsultation,
  type Consultation,
  type ConsultationAnswer,
  type ConsultationMe,
  type ConsultationQuestionResult,
  REPUBLICA_ORGANIZATION_ID,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { afterCursor, afterCursorBy, paginate, paginateBy } from '../../lib/cursor.ts';
import { ApiHttpError, type ErrorDetail } from '../../lib/errors.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';
import { sentFields } from './cms/shared.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
};

const questionSelect = {
  id: true,
  kind: true,
  prompt: true,
  required: true,
  maxChoices: true,
  scaleMinLabel: true,
  scaleMaxLabel: true,
  options: { select: { id: true, label: true }, orderBy: { sortOrder: 'asc' } },
} as const satisfies Prisma.ConsultationQuestionSelect;

const select = {
  id: true,
  title: true,
  description: true,
  status: true,
  audience: true,
  scope: true,
  scopeRegionId: true,
  scopeMunicipalityId: true,
  resultsVisibility: true,
  closesAt: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  proposal: {
    select: {
      id: true,
      slug: true,
      title: true,
      visibility: true,
      status: true,
      publishedAt: true,
      deletedAt: true,
    },
  },
  scopeRegion: { select: { slug: true, name: true } },
  scopeMunicipality: { select: { slug: true, name: true } },
  questions: { select: questionSelect, orderBy: { sortOrder: 'asc' } },
  _count: { select: { participations: true } },
} as const satisfies Prisma.ConsultationSelect;
type Row = Prisma.ConsultationGetPayload<{ select: typeof select }>;

const isClosed = (row: { closesAt: Date | null }, now: Date) =>
  row.closesAt !== null && row.closesAt <= now;
const isMember = (p: Principal) => p.roles.some((grant) => grant.role === 'MEMBER');
const conflict = (issue: string) => new ApiHttpError('CONFLICT', [{ path: 'consultation', issue }]);

/** A proposta só se mostra ao público se for pública. */
const isPublicProposal = (p: NonNullable<Row['proposal']>) =>
  p.visibility === 'public' &&
  p.deletedAt === null &&
  p.publishedAt !== null &&
  (PUBLIC_PROPOSAL_STATUSES as readonly string[]).includes(p.status);

const territoryOf = (row: Row) =>
  row.scope === 'island'
    ? row.scopeRegion
    : row.scope === 'municipality'
      ? row.scopeMunicipality
      : null;

type Groups = {
  questionId: string;
  optionId: string | null;
  scaleValue: number | null;
  n: number;
}[];

/** Contagens por pergunta, opção e valor das consultas pedidas (uma só consulta à BD). */
async function countAnswers(db: Database, ids: string[]): Promise<Groups> {
  if (ids.length === 0) return [];
  const groups = await db.consultationAnswer.groupBy({
    by: ['questionId', 'optionId', 'scaleValue'],
    where: { consultationId: { in: ids } },
    _count: { _all: true },
  });
  return groups.map((g) => ({ ...g, n: g._count._all }));
}

/**
 * Resultados por pergunta. Escolha múltipla: uma linha por opção escolhida, por isso não se
 * sabe quantas pessoas responderam a essa pergunta (`answered` fica por contar: as
 * percentagens fazem-se sobre quem participou). Comentários: só quantos (os textos vão
 * para o relatório).
 */
function resultsOf(row: Row, groups: Groups): ConsultationQuestionResult[] {
  return row.questions.map((q) => {
    const mine = groups.filter((g) => g.questionId === q.id);
    const options = q.options.map((o) => ({
      optionId: o.id,
      count: mine.find((g) => g.optionId === o.id)?.n ?? 0,
    }));
    const scale =
      q.kind === 'scale'
        ? CONSULTATION_SCALE.map((value) => ({
            value,
            count: mine.find((g) => g.scaleValue === value)?.n ?? 0,
          }))
        : [];
    const total = mine.reduce((sum, g) => sum + g.n, 0);
    const weighted = scale.reduce((sum, s) => sum + s.value * s.count, 0);
    return {
      questionId: q.id,
      answered: q.kind === 'multiple_choice' ? row._count.participations : total,
      options,
      scale,
      average: q.kind === 'scale' && total > 0 ? Math.round((weighted / total) * 10) / 10 : null,
    };
  });
}

/** O que muda no registo de auditoria (nunca respostas nem quem respondeu). */
const auditView = (row: Row) => ({
  title: row.title,
  status: row.status,
  proposalId: row.proposal?.id ?? null,
  audience: row.audience,
  scope: row.scope,
  scopeRegionId: row.scopeRegionId,
  scopeMunicipalityId: row.scopeMunicipalityId,
  resultsVisibility: row.resultsVisibility,
  closesAt: row.closesAt?.toISOString() ?? null,
  questions: row.questions.map((q) => ({
    kind: q.kind,
    prompt: q.prompt,
    required: q.required,
    options: q.options.map((o) => o.label),
  })),
});

/** Perguntas a criar (com as opções), a partir do que o painel enviou. */
const questionsData = (questions: z.output<typeof consultationCreateSchema>['questions']) =>
  questions.map((q, sortOrder) => ({
    kind: q.kind,
    prompt: q.prompt,
    required: q.required,
    maxChoices: q.kind === 'multiple_choice' ? q.maxChoices : 1,
    scaleMinLabel: q.kind === 'scale' ? q.scaleMinLabel || null : null,
    scaleMaxLabel: q.kind === 'scale' ? q.scaleMaxLabel || null : null,
    sortOrder,
    options: { create: q.options.map((label, i) => ({ label, sortOrder: i })) },
  }));

/**
 * Consultas (nível 3 de voto, docs/voting.md, entrega 2.7). Como nas sondagens: resultado
 * indicativo; participação (`consultation_participations`) e respostas
 * (`consultation_answers`) sem ligação entre si, com hora arredondada; uma participação por
 * pessoa; fecho pela hora; resultados só depois de fechar (ou depois de responder, se a
 * consulta o permitir). Cada resposta a cada pergunta é uma linha solta: nem as respostas
 * da mesma pessoa ficam ligadas entre si. Âmbito territorial: fora do nacional, só membros
 * com adesão aprovada nesse território. Gestão com `consultation:manage` e auditoria.
 */
export const consultationRoutes: FastifyPluginAsyncZod<{ db: Database; isDemo: boolean }> = async (
  app,
  { db, isDemo },
) => {
  const publishedWhere = (now: Date) =>
    ({
      status: 'published',
      publishedAt: { not: null, lte: now },
      closesAt: { not: null },
    }) as const satisfies Prisma.ConsultationWhereInput;

  /** Território da adesão aprovada (null: não é membro aprovado). */
  async function memberTerritory(userId: string) {
    const m = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: REPUBLICA_ORGANIZATION_ID, userId } },
      select: {
        status: true,
        municipalityId: true,
        diasporaCountry: true,
        municipality: { select: { regionId: true } },
      },
    });
    return m?.status === 'approved' ? m : null;
  }

  async function eligibility(
    row: Pick<Row, 'audience' | 'scope' | 'scopeRegionId' | 'scopeMunicipalityId'>,
    principal: Principal,
  ): Promise<ConsultationMe['reason']> {
    if (row.audience === 'everyone') return null;
    if (!isMember(principal)) return 'members_only';
    if (row.scope === 'national') return null;
    const m = await memberTerritory(principal.userId);
    if (!m) return 'members_only';
    const inside =
      row.scope === 'diaspora'
        ? m.diasporaCountry !== null
        : row.scope === 'island'
          ? m.municipality?.regionId === row.scopeRegionId
          : m.municipalityId === row.scopeMunicipalityId;
    return inside ? null : 'out_of_scope';
  }

  async function present(rows: Row[], principal: Principal | null, now: Date) {
    const ids = rows.map((r) => r.id);
    const mine = principal
      ? new Set(
          (
            await db.consultationParticipation.findMany({
              where: { userId: principal.userId, consultationId: { in: ids } },
              select: { consultationId: true },
            })
          ).map((r) => r.consultationId),
        )
      : new Set<string>();
    const visible = rows.filter(
      (r) => isClosed(r, now) || (r.resultsVisibility === 'after_answer' && mine.has(r.id)),
    );
    const groups = await countAnswers(
      db,
      visible.map((r) => r.id),
    );
    const out: Consultation[] = [];
    for (const row of rows) {
      const reason = principal ? await eligibility(row, principal) : null;
      out.push({
        id: row.id,
        title: row.title,
        description: row.description,
        proposal:
          row.proposal && isPublicProposal(row.proposal)
            ? { slug: row.proposal.slug, title: row.proposal.title }
            : null,
        audience: row.audience,
        scope: row.scope,
        territory: territoryOf(row),
        resultsVisibility: row.resultsVisibility,
        questions: row.questions,
        phase: isClosed(row, now) ? 'closed' : 'open',
        publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
        closesAt: (row.closesAt ?? now).toISOString(),
        participants: row._count.participations,
        results: visible.includes(row) ? resultsOf(row, groups) : null,
        me: principal
          ? { participated: mine.has(row.id), eligible: reason === null, reason }
          : null,
      });
    }
    return out;
  }

  async function findPublished(id: string, now: Date) {
    const row = await db.consultation.findFirst({ where: { id, ...publishedWhere(now) }, select });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  const setCache = (request: FastifyRequest, reply: { header(k: string, v: string): unknown }) => {
    if (request.principal) {
      reply.header('cache-control', 'private, no-store');
    } else {
      reply.header('cache-control', 'public, max-age=15');
      reply.header('vary', 'Authorization');
    }
  };

  // ───────────────────────── Público ─────────────────────────

  app.get(
    '/consultations',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['consultas'],
        summary: 'Consultas abertas ou fechadas (mais recentes primeiro); filtro por proposta',
        querystring: consultationListQuerySchema,
        response: { 200: consultationPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { phase, proposalId, limit, cursor } = request.query;
      const now = new Date();
      const rows = await db.consultation.findMany({
        where: {
          AND: [
            publishedWhere(now),
            { closesAt: phase === 'open' ? { gt: now } : { lte: now } },
            proposalId ? { proposalId } : {},
            afterCursor(cursor),
          ],
        },
        select,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginate(rows, limit);
      setCache(request, reply);
      return { data: await present(page, request.principal, now), nextCursor };
    },
  );

  app.get(
    '/consultations/:id',
    {
      config: { access: 'optional' },
      schema: {
        tags: ['consultas'],
        summary: 'Uma consulta publicada (rascunhos dão 404)',
        params: idParamsSchema,
        response: { 200: consultationSchema, ...errors },
      },
    },
    async (request, reply) => {
      const now = new Date();
      const row = await findPublished(request.params.id, now);
      setCache(request, reply);
      const [consultation] = await present([row], request.principal, now);
      return consultation;
    },
  );

  /** Valida as respostas contra o questionário; devolve as linhas a gravar (sem a pessoa). */
  function answerRows(row: Row, answers: ConsultationAnswer['answers']) {
    const issues: ErrorDetail[] = [];
    const data: Prisma.ConsultationAnswerCreateManyInput[] = [];
    const byQuestion = new Map(answers.map((a) => [a.questionId, a]));
    for (const a of answers) {
      if (!row.questions.some((q) => q.id === a.questionId)) {
        issues.push({ path: `body.answers.${a.questionId}`, issue: 'invalid' });
      }
    }
    for (const q of row.questions) {
      const a = byQuestion.get(q.id);
      const path = `body.answers.${q.id}`;
      if (!a) {
        if (q.required) issues.push({ path, issue: 'required' });
        continue;
      }
      const base = { consultationId: row.id, questionId: q.id };
      if (q.kind === 'single_choice' || q.kind === 'multiple_choice') {
        const ids = a.optionIds ?? [];
        const valid = new Set(q.options.map((o) => o.id));
        if (ids.length === 0 || !ids.every((id) => valid.has(id))) {
          issues.push({ path, issue: 'invalid' });
        } else if (ids.length > q.maxChoices) {
          issues.push({ path, issue: 'too_many' });
        } else {
          data.push(...ids.map((optionId) => ({ ...base, optionId })));
        }
      } else if (q.kind === 'scale') {
        if (a.value === undefined) issues.push({ path, issue: 'invalid' });
        else data.push({ ...base, scaleValue: a.value });
      } else if (a.text === undefined) {
        issues.push({ path, issue: 'invalid' });
      } else {
        data.push({ ...base, text: a.text });
      }
    }
    if (issues.length > 0) throw new ApiHttpError('VALIDATION_ERROR', issues);
    return data;
  }

  app.post(
    '/me/consultations/:id/answer',
    {
      config: {
        access: { permission: 'consultation:answer' },
        rateLimit: { max: 20, timeWindow: '1 minute' },
      },
      schema: {
        tags: ['consultas'],
        summary:
          'Responder (uma vez; CONFLICT `already_answered` ou `closed`; FORBIDDEN `members_only` ou `out_of_scope`)',
        params: idParamsSchema,
        body: consultationAnswerSchema,
        response: { 200: consultationSchema, ...errors },
      },
    },
    async (request, reply) => {
      const principal = requirePrincipal(request);
      const consultationId = request.params.id;
      const now = new Date();
      const row = await findPublished(consultationId, now);
      // A fila offline pode entregar respostas atrasadas: depois do fecho, recusa-se.
      if (isClosed(row, now)) throw conflict('closed');
      const reason = await eligibility(row, principal);
      if (reason) throw new ApiHttpError('FORBIDDEN', [{ path: 'consultation', issue: reason }]);
      const data = answerRows(row, request.body.answers);
      await db.$transaction(async (tx) => {
        // Fecho confirmado dentro da transação (pode ter fechado entretanto no painel).
        const still = await tx.consultation.count({
          where: { id: consultationId, closesAt: { gt: now } },
        });
        if (still === 0) throw conflict('closed');
        const { count } = await tx.consultationParticipation.createMany({
          data: [{ consultationId, userId: principal.userId }],
          skipDuplicates: true,
        });
        if (count === 0) throw conflict('already_answered');
        // As respostas não levam a pessoa, a participação nem as outras respostas.
        if (data.length > 0) await tx.consultationAnswer.createMany({ data });
      });
      reply.header('cache-control', 'private, no-store');
      const [consultation] = await present(
        [await findPublished(consultationId, now)],
        principal,
        now,
      );
      return consultation;
    },
  );

  // ───────────────────────── Gestão (consultation:manage) ─────────────────────────

  async function toAdmin(row: Row, now: Date): Promise<AdminConsultation> {
    const closed = row.status === 'published' && isClosed(row, now);
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      status: row.status,
      phase: row.status === 'draft' ? 'draft' : closed ? 'closed' : 'open',
      proposal: row.proposal
        ? { id: row.proposal.id, slug: row.proposal.slug, title: row.proposal.title }
        : null,
      audience: row.audience,
      scope: row.scope,
      territory: territoryOf(row),
      resultsVisibility: row.resultsVisibility,
      questions: row.questions,
      closesAt: row.closesAt?.toISOString() ?? null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      participants: row._count.participations,
      results: closed ? resultsOf(row, await countAnswers(db, [row.id])) : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async function load(id: string) {
    const row = await db.consultation.findUnique({ where: { id }, select });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  /**
   * A proposta tem de existir; o território vem por slug (como o concelho das propostas) e
   * passa a id. Devolve os ids (undefined: não enviado; null: retirado).
   */
  async function resolveRefs(v: {
    proposalId?: string | null | undefined;
    scopeRegion?: string | null | undefined;
    scopeMunicipality?: string | null | undefined;
  }) {
    const issues: ErrorDetail[] = [];
    if (v.proposalId) {
      const found = await db.proposal.count({ where: { id: v.proposalId, deletedAt: null } });
      if (found === 0) issues.push({ path: 'body.proposalId', issue: 'invalid' });
    }
    const region = v.scopeRegion
      ? await db.region.findUnique({ where: { slug: v.scopeRegion }, select: { id: true } })
      : null;
    if (v.scopeRegion && !region) issues.push({ path: 'body.scopeRegion', issue: 'invalid' });
    const municipality = v.scopeMunicipality
      ? await db.municipality.findUnique({
          where: { slug: v.scopeMunicipality },
          select: { id: true },
        })
      : null;
    if (v.scopeMunicipality && !municipality) {
      issues.push({ path: 'body.scopeMunicipality', issue: 'invalid' });
    }
    if (issues.length > 0) throw new ApiHttpError('VALIDATION_ERROR', issues);
    return {
      scopeRegionId: v.scopeRegion === undefined ? undefined : (region?.id ?? null),
      scopeMunicipalityId:
        v.scopeMunicipality === undefined ? undefined : (municipality?.id ?? null),
    };
  }

  /** Território coerente com o âmbito (o que não se aplica fica vazio). */
  const territoryFields = (v: {
    scope: string;
    scopeRegionId?: string | null | undefined;
    scopeMunicipalityId?: string | null | undefined;
  }) => ({
    scopeRegionId: v.scope === 'island' ? (v.scopeRegionId ?? null) : null,
    scopeMunicipalityId: v.scope === 'municipality' ? (v.scopeMunicipalityId ?? null) : null,
  });

  async function audit(
    tx: Prisma.TransactionClient,
    request: FastifyRequest,
    actorId: string,
    action: string,
    entityId: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
  ) {
    await tx.auditLog.create({
      data: {
        actorId,
        action,
        entityType: 'consultation',
        entityId,
        ...(before && { before: before as Prisma.InputJsonValue }),
        ...(after && { after: after as Prisma.InputJsonValue }),
        requestId: request.id,
      },
    });
  }

  const adminSchema = (summary: string) => ({
    tags: ['consultas'],
    summary,
    params: idParamsSchema,
    response: { 200: adminConsultationSchema, ...errors },
  });

  app.get(
    '/admin/consultations',
    {
      config: { access: { permission: 'consultation:manage' } },
      schema: {
        tags: ['consultas'],
        summary: 'Consultas no painel (rascunhos, abertas e fechadas), mais recentes primeiro',
        querystring: adminConsultationListQuerySchema,
        response: { 200: adminConsultationPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { phase, limit, cursor } = request.query;
      const now = new Date();
      const byPhase: Prisma.ConsultationWhereInput =
        phase === 'draft'
          ? { status: 'draft' }
          : phase === 'open'
            ? { status: 'published', closesAt: { gt: now } }
            : phase === 'closed'
              ? { status: 'published', closesAt: { lte: now } }
              : {};
      const rows = await db.consultation.findMany({
        where: { AND: [byPhase, afterCursorBy('updatedAt', cursor)] },
        select,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const { page, nextCursor } = paginateBy(rows, limit, (r) => r.updatedAt);
      reply.header('cache-control', 'private, no-store');
      return { data: await Promise.all(page.map((r) => toAdmin(r, now))), nextCursor };
    },
  );

  app.get(
    '/admin/consultations/:id',
    {
      config: { access: { permission: 'consultation:manage' } },
      schema: adminSchema('Uma consulta no painel'),
    },
    async (request, reply) => {
      reply.header('cache-control', 'private, no-store');
      return toAdmin(await load(request.params.id), new Date());
    },
  );

  app.post(
    '/admin/consultations',
    {
      config: { access: { permission: 'consultation:manage' } },
      schema: {
        tags: ['consultas'],
        summary: 'Criar uma consulta em rascunho (com o questionário)',
        body: consultationCreateSchema,
        response: { 201: adminConsultationSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const {
        questions,
        description,
        closesAt,
        proposalId,
        scopeRegion,
        scopeMunicipality,
        ...fields
      } = request.body;
      const refs = await resolveRefs({ proposalId, scopeRegion, scopeMunicipality });
      const id = await db.$transaction(async (tx) => {
        const row = await tx.consultation.create({
          data: {
            ...fields,
            ...territoryFields({ scope: fields.scope, ...refs }),
            description: description || null,
            proposalId: proposalId ?? null,
            closesAt: closesAt ? new Date(closesAt) : null,
            authorId: p.userId,
            isDemo,
            questions: { create: questionsData(questions) },
          },
          select,
        });
        await audit(tx, request, p.userId, 'consultation.create', row.id, null, auditView(row));
        return row.id;
      });
      return reply.status(201).send(await toAdmin(await load(id), new Date()));
    },
  );

  app.patch(
    '/admin/consultations/:id',
    {
      config: { access: { permission: 'consultation:manage' } },
      schema: {
        ...adminSchema('Editar um rascunho (publicada: CONFLICT `locked`)'),
        body: consultationUpdateSchema,
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'draft') throw conflict('locked');
      const { questions, description, closesAt, scopeRegion, scopeMunicipality, ...fields } =
        request.body;
      const refs = await resolveRefs({
        proposalId: fields.proposalId,
        scopeRegion,
        scopeMunicipality,
      });
      // Âmbito e público avaliados no conjunto (o que não veio fica como estava).
      const audience = fields.audience ?? before.audience;
      const scope = fields.scope ?? before.scope;
      if (scope !== 'national' && audience !== 'members') {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.audience', issue: 'invalid' }]);
      }
      const territory = territoryFields({
        scope,
        scopeRegionId: refs.scopeRegionId !== undefined ? refs.scopeRegionId : before.scopeRegionId,
        scopeMunicipalityId:
          refs.scopeMunicipalityId !== undefined
            ? refs.scopeMunicipalityId
            : before.scopeMunicipalityId,
      });
      if (
        (scope === 'island' && !territory.scopeRegionId) ||
        (scope === 'municipality' && !territory.scopeMunicipalityId)
      ) {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.scope', issue: 'invalid' }]);
      }
      await db.$transaction(async (tx) => {
        const { count } = await tx.consultation.updateMany({
          where: { id: before.id, status: 'draft' },
          data: {
            ...sentFields(fields),
            ...territory,
            ...(description !== undefined && { description: description || null }),
            ...(closesAt !== undefined && { closesAt: closesAt ? new Date(closesAt) : null }),
          },
        });
        if (count === 0) throw conflict('locked');
        if (questions) {
          await tx.consultationQuestion.deleteMany({ where: { consultationId: before.id } });
          for (const q of questionsData(questions)) {
            await tx.consultationQuestion.create({ data: { ...q, consultationId: before.id } });
          }
        }
        const after = await tx.consultation.findUniqueOrThrow({ where: { id: before.id }, select });
        await audit(
          tx,
          request,
          p.userId,
          'consultation.update',
          before.id,
          auditView(before),
          auditView(after),
        );
      });
      return toAdmin(await load(before.id), new Date());
    },
  );

  app.post(
    '/admin/consultations/:id/publish',
    {
      config: { access: { permission: 'consultation:manage' } },
      schema: adminSchema(
        'Publicar (abre já; fecha sozinha na data de fecho, entre 1 hora e 1 ano)',
      ),
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'draft') throw conflict('already_published');
      const now = new Date();
      if (!before.closesAt) {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'closesAt', issue: 'required' }]);
      }
      const duration = before.closesAt.getTime() - now.getTime();
      if (duration < POLL_MIN_DURATION_MS) {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'closesAt', issue: 'too_soon' }]);
      }
      if (duration > POLL_MAX_DURATION_MS) {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'closesAt', issue: 'too_far' }]);
      }
      await db.$transaction(async (tx) => {
        const { count } = await tx.consultation.updateMany({
          where: { id: before.id, status: 'draft', closesAt: before.closesAt },
          data: { status: 'published', publishedAt: now },
        });
        if (count === 0) throw conflict('already_published');
        await audit(tx, request, p.userId, 'consultation.publish', before.id, auditView(before), {
          ...auditView(before),
          status: 'published',
          publishedAt: now.toISOString(),
        });
      });
      return toAdmin(await load(before.id), now);
    },
  );

  app.post(
    '/admin/consultations/:id/close',
    {
      config: { access: { permission: 'consultation:manage' } },
      schema: adminSchema('Fechar já, antes da data de fecho (fica na auditoria)'),
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      const now = new Date();
      if (before.status === 'draft') throw conflict('draft');
      if (isClosed(before, now)) throw conflict('closed');
      await db.$transaction(async (tx) => {
        const { count } = await tx.consultation.updateMany({
          where: { id: before.id, status: 'published', closesAt: { gt: now } },
          data: { closesAt: now },
        });
        if (count === 0) throw conflict('closed');
        await audit(
          tx,
          request,
          p.userId,
          'consultation.close',
          before.id,
          { closesAt: before.closesAt?.toISOString() ?? null },
          { closesAt: now.toISOString() },
        );
      });
      return toAdmin(await load(before.id), now);
    },
  );

  app.delete(
    '/admin/consultations/:id',
    {
      config: { access: { permission: 'consultation:manage' } },
      schema: {
        tags: ['consultas'],
        summary: 'Apagar um rascunho (publicada: CONFLICT `locked`)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'draft') throw conflict('locked');
      await db.$transaction(async (tx) => {
        const { count } = await tx.consultation.deleteMany({
          where: { id: before.id, status: 'draft' },
        });
        if (count === 0) throw conflict('locked');
        await audit(
          tx,
          request,
          p.userId,
          'consultation.delete',
          before.id,
          auditView(before),
          null,
        );
      });
      return reply.status(204).send(null);
    },
  );

  app.get(
    '/admin/consultations/:id/report',
    {
      config: { access: { permission: 'consultation:manage' } },
      schema: {
        tags: ['consultas'],
        summary: 'Relatório (só depois de fechar): resultados e comentários anónimos',
        params: idParamsSchema,
        response: { 200: consultationReportSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const now = new Date();
      const row = await load(request.params.id);
      if (row.status === 'draft' || !isClosed(row, now)) throw conflict('not_closed');
      const textQuestions = row.questions.filter((q) => q.kind === 'text').map((q) => q.id);
      // Por id (aleatório): sem ordem temporal, não se reconstitui quem escreveu o quê.
      const texts = await db.consultationAnswer.findMany({
        where: { consultationId: row.id, questionId: { in: textQuestions }, text: { not: null } },
        select: { questionId: true, text: true },
        orderBy: { id: 'asc' },
      });
      // Quem viu o relatório (com os comentários) fica registado.
      await db.$transaction((tx) =>
        audit(tx, request, p.userId, 'consultation.report', row.id, null, null),
      );
      reply.header('cache-control', 'private, no-store');
      return {
        consultation: await toAdmin(row, now),
        comments: textQuestions.map((questionId) => ({
          questionId,
          texts: texts.filter((t) => t.questionId === questionId).map((t) => t.text ?? ''),
        })),
      };
    },
  );
};
