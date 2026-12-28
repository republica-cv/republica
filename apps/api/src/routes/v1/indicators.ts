import type { Database, Prisma } from '@republica/database';
import {
  adminIndicatorListQuerySchema,
  adminIndicatorListSchema,
  adminIndicatorSchema,
  apiErrorSchema,
  idParamsSchema,
  indicatorCreateSchema,
  indicatorListQuerySchema,
  indicatorListSchema,
  indicatorParamsSchema,
  indicatorReportQuerySchema,
  indicatorSchema,
  indicatorUpdateSchema,
  indicatorValuesPutSchema,
  parsePeriod,
  periodKey,
  type AdminIndicator,
  type AdminIndicatorSummary,
  type IndicatorFrequency,
  type IndicatorSummary,
  type IndicatorValue,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { slugify, uniqueSlug } from '../../cms/slug.ts';
import { ApiHttpError, type ErrorDetail } from '../../lib/errors.ts';
import { indicatorReport, reportLocale } from '../../reports/content.ts';
import { renderPdf } from '../../reports/render.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
  429: apiErrorSchema,
};

const fields = {
  id: true,
  slug: true,
  theme: true,
  title: true,
  description: true,
  unit: true,
  decimals: true,
  frequency: true,
  sourceName: true,
  sourceUrl: true,
  methodology: true,
  status: true,
  isDemo: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { values: true } },
} as const satisfies Prisma.IndicatorSelect;

const valueFields = { periodStart: true, value: true, note: true } as const;

/** Com os dois valores mais recentes (lista) ou com o histórico todo (detalhe). */
const summarySelect = {
  ...fields,
  values: { select: valueFields, orderBy: { periodStart: 'desc' }, take: 2 },
} as const satisfies Prisma.IndicatorSelect;
const detailSelect = {
  ...fields,
  values: { select: valueFields, orderBy: { periodStart: 'asc' } },
} as const satisfies Prisma.IndicatorSelect;

type Row = Prisma.IndicatorGetPayload<{ select: typeof summarySelect }>;
type ValueRow = Row['values'][number];

const conflict = (issue: string) => new ApiHttpError('CONFLICT', [{ path: 'indicator', issue }]);

function toValue(v: ValueRow, frequency: IndicatorFrequency): IndicatorValue {
  return {
    period: periodKey(v.periodStart.getUTCFullYear(), v.periodStart.getUTCMonth() + 1, frequency),
    value: v.value.toNumber(),
    note: v.note,
  };
}

/** Campos de um indicador; `newestFirst`: os valores vêm do mais recente para o mais antigo. */
function summary(row: Row, newestFirst: ValueRow[]): IndicatorSummary {
  const [latest, previous] = newestFirst;
  return {
    id: row.id,
    slug: row.slug,
    theme: row.theme,
    title: row.title,
    description: row.description,
    unit: row.unit,
    decimals: row.decimals,
    frequency: row.frequency,
    source: { name: row.sourceName, url: row.sourceUrl },
    methodology: row.methodology,
    latest: latest ? toValue(latest, row.frequency) : null,
    previous: previous ? toValue(previous, row.frequency) : null,
    valuesCount: row._count.values,
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    isDemo: row.isDemo,
  };
}

const detail = (row: Row) => ({
  ...summary(row, [...row.values].reverse()),
  values: row.values.map((v) => toValue(v, row.frequency)),
});

const adminFields = (row: Row) => ({
  status: row.status,
  createdAt: row.createdAt.toISOString(),
});

/** Campo de CSV (RFC 4180): entre aspas se tiver vírgula, aspas ou mudança de linha. */
const csvField = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/** Para o registo de auditoria: os campos editáveis (sem o histórico). */
const auditView = (row: Row) => ({
  theme: row.theme,
  title: row.title,
  description: row.description,
  unit: row.unit,
  decimals: row.decimals,
  frequency: row.frequency,
  sourceName: row.sourceName,
  sourceUrl: row.sourceUrl,
  methodology: row.methodology,
  status: row.status,
  values: row._count.values,
});

/**
 * Observatório (entrega 3.1, especificação §18). Leitura pública só dos indicadores
 * publicados; editores e analistas (`data:manage`) gerem-nos no painel. **Nunca números
 * sem fonte:** a fonte e a metodologia são obrigatórias desde o rascunho, e só se
 * publica com pelo menos um valor.
 */
export const indicatorRoutes: FastifyPluginAsyncZod<{
  db: Database;
  isDemo: boolean;
  /** Para as ligações do relatório em PDF. */
  publicWebUrl: string;
}> = async (app, { db, isDemo, publicWebUrl }) => {
  async function findPublished(slug: string) {
    const row = await db.indicator.findFirst({
      where: { slug, status: 'published' },
      select: detailSelect,
    });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  async function load(id: string) {
    const row = await db.indicator.findUnique({ where: { id }, select: detailSelect });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  const toAdmin = (row: Row): AdminIndicator => ({ ...detail(row), ...adminFields(row) });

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
        entityType: 'indicator',
        entityId,
        ...(before && { before: before as Prisma.InputJsonValue }),
        ...(after && { after: after as Prisma.InputJsonValue }),
        requestId: request.id,
      },
    });
  }

  // ───────────────────────── Público ─────────────────────────

  app.get(
    '/indicators',
    {
      config: { access: 'public' },
      schema: {
        tags: ['dados'],
        summary: 'Observatório: indicadores publicados, com o valor atual e o anterior',
        querystring: indicatorListQuerySchema,
        response: { 200: indicatorListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const rows = await db.indicator.findMany({
        where: {
          status: 'published',
          ...(request.query.theme && { theme: request.query.theme }),
        },
        select: summarySelect,
        orderBy: [{ theme: 'asc' }, { title: 'asc' }, { id: 'asc' }],
      });
      reply.header('cache-control', 'public, max-age=60');
      return { data: rows.map((row) => summary(row, row.values)) };
    },
  );

  app.get(
    '/indicators/:slug',
    {
      config: { access: 'public' },
      schema: {
        tags: ['dados'],
        summary: 'Um indicador com o histórico, a fonte e a metodologia',
        params: indicatorParamsSchema,
        response: { 200: indicatorSchema, ...errors },
      },
    },
    async (request, reply) => {
      const row = await findPublished(request.params.slug);
      reply.header('cache-control', 'public, max-age=60');
      return detail(row);
    },
  );

  app.get(
    '/indicators/:slug/values.csv',
    {
      config: { access: 'public' },
      schema: {
        tags: ['dados'],
        summary: 'Histórico de um indicador em CSV (cada linha com a fonte)',
        params: indicatorParamsSchema,
      },
    },
    async (request, reply) => {
      const row = await findPublished(request.params.slug);
      const lines = [
        'indicator,period,value,unit,source,source_url,note',
        ...row.values.map((v) => {
          const value = toValue(v, row.frequency);
          return [
            row.slug,
            value.period,
            v.value.toString(),
            row.unit,
            row.sourceName,
            row.sourceUrl,
            value.note ?? '',
          ]
            .map(csvField)
            .join(',');
        }),
      ];
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="${row.slug}.csv"`)
        .header('cache-control', 'public, max-age=60')
        .send(`${lines.join('\r\n')}\r\n`);
    },
  );

  app.get(
    '/indicators/:slug/report.pdf',
    {
      // Gerar um PDF custa mais do que um JSON: limite próprio por IP (ADR-018).
      config: { access: 'public', rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['dados'],
        summary: 'Relatório de um indicador em PDF (valores, gráfico, fonte e metodologia)',
        params: indicatorParamsSchema,
        querystring: indicatorReportQuerySchema,
      },
    },
    async (request, reply) => {
      const row = await findPublished(request.params.slug);
      const locale = reportLocale(request.query.locale, request.headers['accept-language']);
      const pdf = await renderPdf(
        indicatorReport(detail(row), { locale, webUrl: publicWebUrl, now: new Date() }),
      );
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', `inline; filename="${row.slug}.pdf"`)
        .header('cache-control', 'public, max-age=60')
        .header('vary', 'accept-language')
        .send(pdf);
    },
  );

  // ───────────────────────── Gestão (data:manage) ─────────────────────────

  const adminSchema = (summaryText: string) => ({
    tags: ['dados'],
    summary: summaryText,
    params: idParamsSchema,
    response: { 200: adminIndicatorSchema, ...errors },
  });

  app.get(
    '/admin/indicators',
    {
      config: { access: { permission: 'data:manage' } },
      schema: {
        tags: ['dados'],
        summary: 'Todos os indicadores (rascunhos, publicados e arquivados)',
        querystring: adminIndicatorListQuerySchema,
        response: { 200: adminIndicatorListSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { status, theme } = request.query;
      const rows = await db.indicator.findMany({
        where: { ...(status && { status }), ...(theme && { theme }) },
        select: summarySelect,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      });
      reply.header('cache-control', 'private, no-store');
      return {
        data: rows.map((row): AdminIndicatorSummary => ({
          ...summary(row, row.values),
          ...adminFields(row),
        })),
      };
    },
  );

  app.get(
    '/admin/indicators/:id',
    { config: { access: { permission: 'data:manage' } }, schema: adminSchema('Um indicador') },
    async (request, reply) => {
      reply.header('cache-control', 'private, no-store');
      return toAdmin(await load(request.params.id));
    },
  );

  app.post(
    '/admin/indicators',
    {
      config: { access: { permission: 'data:manage' } },
      schema: {
        tags: ['dados'],
        summary: 'Criar um indicador em rascunho (com fonte e metodologia)',
        body: indicatorCreateSchema,
        response: { 201: adminIndicatorSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { description, ...rest } = request.body;
      const slug = await uniqueSlug(
        slugify(rest.title),
        async (s) => (await db.indicator.count({ where: { slug: s } })) > 0,
      );
      const id = await db.$transaction(async (tx) => {
        const row = await tx.indicator.create({
          data: { ...rest, slug, description: description || null, authorId: p.userId, isDemo },
          select: detailSelect,
        });
        await audit(tx, request, p.userId, 'indicator.create', row.id, null, auditView(row));
        return row.id;
      });
      return reply.status(201).send(toAdmin(await load(id)));
    },
  );

  app.patch(
    '/admin/indicators/:id',
    {
      config: { access: { permission: 'data:manage' } },
      schema: {
        ...adminSchema(
          'Editar (arquivado: CONFLICT `archived`; a frequência só muda sem valores: `has_values`)',
        ),
        body: indicatorUpdateSchema,
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status === 'archived') throw conflict('archived');
      const b = request.body;
      if (b.frequency && b.frequency !== before.frequency && before._count.values > 0) {
        throw conflict('has_values');
      }
      const after = await db.$transaction(async (tx) => {
        const row = await tx.indicator.update({
          where: { id: before.id },
          data: {
            ...(b.theme && { theme: b.theme }),
            ...(b.title !== undefined && { title: b.title }),
            ...(b.description !== undefined && { description: b.description || null }),
            ...(b.unit !== undefined && { unit: b.unit }),
            ...(b.decimals !== undefined && { decimals: b.decimals }),
            ...(b.frequency && { frequency: b.frequency }),
            ...(b.sourceName !== undefined && { sourceName: b.sourceName }),
            ...(b.sourceUrl !== undefined && { sourceUrl: b.sourceUrl }),
            ...(b.methodology !== undefined && { methodology: b.methodology }),
          },
          select: detailSelect,
        });
        await audit(
          tx,
          request,
          p.userId,
          'indicator.update',
          before.id,
          auditView(before),
          auditView(row),
        );
        return row;
      });
      return toAdmin(after);
    },
  );

  app.put(
    '/admin/indicators/:id/values',
    {
      config: { access: { permission: 'data:manage' } },
      schema: {
        ...adminSchema(
          'Substituir o histórico (cada período na forma da frequência: 2024, 2024-T2 ou 2024-03)',
        ),
        body: indicatorValuesPutSchema,
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status === 'archived') throw conflict('archived');
      const issues: ErrorDetail[] = [];
      const rows = request.body.values.map((v, i) => {
        const start = parsePeriod(v.period, before.frequency);
        if (!start) issues.push({ path: `body.values.${i}.period`, issue: 'period_format' });
        return {
          indicatorId: before.id,
          periodStart: new Date(Date.UTC(start?.year ?? 1900, (start?.month ?? 1) - 1, 1)),
          value: v.value,
          note: v.note || null,
        };
      });
      if (issues.length > 0) throw new ApiHttpError('VALIDATION_ERROR', issues);
      const after = await db.$transaction(async (tx) => {
        await tx.indicatorValue.deleteMany({ where: { indicatorId: before.id } });
        await tx.indicatorValue.createMany({ data: rows });
        // O histórico mudou: conta como atualização do indicador ("última atualização").
        const row = await tx.indicator.update({
          where: { id: before.id },
          data: { updatedAt: new Date() },
          select: detailSelect,
        });
        await audit(
          tx,
          request,
          p.userId,
          'indicator.values',
          before.id,
          { values: before.values.map((v) => toValue(v, before.frequency)) },
          { values: row.values.map((v) => toValue(v, row.frequency)) },
        );
        return row;
      });
      return toAdmin(after);
    },
  );

  app.post(
    '/admin/indicators/:id/publish',
    {
      config: { access: { permission: 'data:manage' } },
      schema: adminSchema(
        'Publicar (ou voltar a publicar um arquivado). Sem valores: VALIDATION_ERROR `values`',
      ),
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status === 'published') throw conflict('already_published');
      if (before._count.values === 0) {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'values', issue: 'required' }]);
      }
      const now = new Date();
      await db.$transaction(async (tx) => {
        const { count } = await tx.indicator.updateMany({
          where: { id: before.id, status: { not: 'published' } },
          data: { status: 'published', publishedAt: before.publishedAt ?? now },
        });
        if (count === 0) throw conflict('already_published');
        await audit(
          tx,
          request,
          p.userId,
          'indicator.publish',
          before.id,
          { status: before.status },
          { status: 'published' },
        );
      });
      return toAdmin(await load(before.id));
    },
  );

  app.post(
    '/admin/indicators/:id/archive',
    {
      config: { access: { permission: 'data:manage' } },
      schema: adminSchema('Arquivar (sai do Observatório; o histórico fica guardado)'),
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'published') throw conflict('not_published');
      await db.$transaction(async (tx) => {
        const { count } = await tx.indicator.updateMany({
          where: { id: before.id, status: 'published' },
          data: { status: 'archived' },
        });
        if (count === 0) throw conflict('not_published');
        await audit(
          tx,
          request,
          p.userId,
          'indicator.archive',
          before.id,
          { status: 'published' },
          { status: 'archived' },
        );
      });
      return toAdmin(await load(before.id));
    },
  );

  app.delete(
    '/admin/indicators/:id',
    {
      config: { access: { permission: 'data:manage' } },
      schema: {
        tags: ['dados'],
        summary: 'Apagar um rascunho nunca publicado (senão: CONFLICT `locked`; arquiva-se)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'draft' || before.publishedAt) throw conflict('locked');
      await db.$transaction(async (tx) => {
        const { count } = await tx.indicator.deleteMany({
          where: { id: before.id, status: 'draft', publishedAt: null },
        });
        if (count === 0) throw conflict('locked');
        await audit(tx, request, p.userId, 'indicator.delete', before.id, auditView(before), null);
      });
      return reply.status(204).send(null);
    },
  );
};
