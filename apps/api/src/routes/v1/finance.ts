import type { Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import {
  adminFinanceEntryPageSchema,
  adminFinanceEntrySchema,
  adminFinanceListQuerySchema,
  apiErrorSchema,
  FINANCE_CURRENCY,
  FINANCE_KINDS,
  financeEntryCreateSchema,
  financeEntryPageSchema,
  financeEntryUpdateSchema,
  financeListQuerySchema,
  financeReportQuerySchema,
  financeSummaryQuerySchema,
  financeSummarySchema,
  financeVoidSchema,
  idParamsSchema,
  type AdminFinanceEntry,
  type FinanceCategory,
  type FinanceEntry,
  type FinanceKind,
  type FinanceSummary,
} from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ApiHttpError, type ErrorDetail } from '../../lib/errors.ts';
import { financeReport, reportLocale } from '../../reports/content.ts';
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

const person = { select: { profile: { select: { displayName: true } } } } as const;
const select = {
  id: true,
  kind: true,
  category: true,
  occurredOn: true,
  amount: true,
  currency: true,
  counterpartyKind: true,
  counterpartyName: true,
  description: true,
  status: true,
  preparedById: true,
  confirmedAt: true,
  voidedAt: true,
  voidReason: true,
  isDemo: true,
  createdAt: true,
  updatedAt: true,
  document: { select: { slug: true, title: true, status: true, deletedAt: true } },
  preparedBy: person,
  confirmedBy: person,
} as const satisfies Prisma.FinanceEntrySelect;
type Row = Prisma.FinanceEntryGetPayload<{ select: typeof select }>;

const conflict = (issue: string) => new ApiHttpError('CONFLICT', [{ path: 'entry', issue }]);
const day = (d: Date) => d.toISOString().slice(0, 10);
const yearRange = (year: number) => ({
  gte: new Date(Date.UTC(year, 0, 1)),
  lt: new Date(Date.UTC(year + 1, 0, 1)),
});

/** Cêntimos exatos (sem erros de vírgula flutuante) → "1234.50". */
const cents = (amount: Prisma.Decimal) => BigInt(amount.toFixed(2).replace('.', ''));
const money = (c: bigint) => {
  const s = c.toString().padStart(3, '0');
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
};

/** Ordem pública: a data do movimento (mais recente primeiro) e o id. */
const cursorSchema = z.object({ d: z.iso.date(), i: z.uuid() });
const encodeCursor = (row: Row) =>
  Buffer.from(JSON.stringify({ d: day(row.occurredOn), i: row.id })).toString('base64url');
function afterCursor(cursor: string | undefined): Prisma.FinanceEntryWhereInput {
  if (!cursor) return {};
  try {
    const { d, i } = cursorSchema.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString()));
    const date = new Date(`${d}T00:00:00Z`);
    return { OR: [{ occurredOn: { lt: date } }, { occurredOn: date, id: { lt: i } }] };
  } catch {
    throw new ApiHttpError('BAD_REQUEST', [{ path: 'cursor', issue: 'invalid' }]);
  }
}
const order = [{ occurredOn: 'desc' }, { id: 'desc' }] as const;

/** Campos públicos. Doações e pessoas singulares nunca levam nome (também na BD). */
function base(row: Row) {
  const document =
    row.document && row.document.status === 'published' && !row.document.deletedAt
      ? { slug: row.document.slug, title: row.document.title }
      : null;
  return {
    id: row.id,
    kind: row.kind,
    category: row.category,
    date: day(row.occurredOn),
    amount: row.amount.toFixed(2),
    currency: FINANCE_CURRENCY,
    counterparty: {
      kind: row.counterpartyKind,
      name:
        row.kind !== 'donation' && row.counterpartyKind === 'organization'
          ? row.counterpartyName
          : null,
    },
    description: row.description,
    document,
    voidReason: row.voidReason,
    voidedAt: row.voidedAt?.toISOString() ?? null,
    isDemo: row.isDemo,
  } as const;
}

const toPublic = (row: Row): FinanceEntry => ({
  ...base(row),
  status: row.status === 'voided' ? 'voided' : 'published',
  publishedAt: (row.confirmedAt ?? row.createdAt).toISOString(),
});

const toAdmin = (row: Row, principal: Principal): AdminFinanceEntry => ({
  ...base(row),
  status: row.status,
  publishedAt: row.confirmedAt?.toISOString() ?? null,
  preparedBy: row.preparedBy ? { name: row.preparedBy.profile?.displayName ?? null } : null,
  confirmedBy: row.confirmedBy ? { name: row.confirmedBy.profile?.displayName ?? null } : null,
  canConfirm: row.status === 'pending' && row.preparedById !== principal.userId,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** Para o registo de auditoria: o que a entrada diz (sem dados das contas). */
const auditView = (row: Row) => ({
  kind: row.kind,
  category: row.category,
  date: day(row.occurredOn),
  amount: row.amount.toFixed(2),
  counterpartyKind: row.counterpartyKind,
  counterpartyName: row.counterpartyName,
  description: row.description,
  document: row.document?.slug ?? null,
  status: row.status,
});

/** Campo de CSV (RFC 4180): entre aspas se tiver vírgula, aspas ou mudança de linha. */
const csvField = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/**
 * Transparência (entrega 3.2, especificação §17). Leitura pública das entradas
 * confirmadas (e das anuladas, com o motivo); a tesouraria (`finance:manage`) lança e
 * **outra pessoa** confirma (quatro olhos, também com CHECK na BD). Doações e pessoas
 * singulares sem nome.
 */
export const financeRoutes: FastifyPluginAsyncZod<{
  db: Database;
  isDemo: boolean;
  /** Para as ligações do relatório em PDF. */
  publicWebUrl: string;
}> = async (app, { db, isDemo, publicWebUrl }) => {
  async function load(id: string) {
    const row = await db.financeEntry.findUnique({ where: { id }, select });
    if (!row) throw new ApiHttpError('NOT_FOUND');
    return row;
  }

  /** O documento de suporte vem por slug e tem de estar publicado. */
  async function documentId(slug: string | null | undefined) {
    if (slug === undefined) return undefined;
    if (slug === null) return null;
    const doc = await db.document.findFirst({
      where: { slug, status: 'published', deletedAt: null },
      select: { id: true },
    });
    if (!doc) {
      throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.document', issue: 'invalid' }]);
    }
    return doc.id;
  }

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
        entityType: 'finance_entry',
        entityId,
        ...(before && { before: before as Prisma.InputJsonValue }),
        ...(after && { after: after as Prisma.InputJsonValue }),
        requestId: request.id,
      },
    });
  }

  const visible: Prisma.FinanceEntryWhereInput = { status: { in: ['published', 'voided'] } };

  async function publishedYears(): Promise<number[]> {
    const rows = await db.$queryRaw<{ year: number }[]>`
      SELECT DISTINCT EXTRACT(YEAR FROM occurred_on)::int AS year
      FROM finance_entries WHERE status = 'published' ORDER BY year DESC`;
    return rows.map((r) => Number(r.year));
  }

  /** Resumo de um ano (o mais recente com entradas, sem `requested`), para o JSON e o PDF. */
  async function yearSummary(requested: number | undefined): Promise<FinanceSummary> {
    const years = await publishedYears();
    const year = requested ?? years[0] ?? new Date().getUTCFullYear();
    const rows = await db.financeEntry.findMany({
      where: { status: 'published', occurredOn: yearRange(year) },
      select: {
        kind: true,
        category: true,
        occurredOn: true,
        amount: true,
        counterpartyKind: true,
        counterpartyName: true,
      },
    });
    const totals = Object.fromEntries(FINANCE_KINDS.map((k) => [k, 0n])) as Record<
      FinanceKind,
      bigint
    >;
    const months = Array.from({ length: 12 }, () => ({ revenue: 0n, expense: 0n, donation: 0n }));
    const categories = new Map<string, bigint>();
    const donations = { person: { count: 0, total: 0n }, organization: { count: 0, total: 0n } };
    const suppliers = new Map<string, { total: bigint; count: number }>();
    for (const r of rows) {
      const c = cents(r.amount);
      totals[r.kind] += c;
      const m = months[r.occurredOn.getUTCMonth()];
      if (m && r.kind !== 'contract') m[r.kind] += c;
      if (r.category) {
        const key = `${r.kind}:${r.category}`;
        categories.set(key, (categories.get(key) ?? 0n) + c);
      }
      if (r.kind === 'donation' && r.counterpartyKind) {
        donations[r.counterpartyKind].count += 1;
        donations[r.counterpartyKind].total += c;
      }
      if (
        (r.kind === 'expense' || r.kind === 'contract') &&
        r.counterpartyKind === 'organization' &&
        r.counterpartyName
      ) {
        const s = suppliers.get(r.counterpartyName) ?? { total: 0n, count: 0 };
        suppliers.set(r.counterpartyName, { total: s.total + c, count: s.count + 1 });
      }
    }
    const summary: FinanceSummary = {
      year,
      currency: FINANCE_CURRENCY,
      years,
      totals: {
        revenue: money(totals.revenue),
        expense: money(totals.expense),
        donation: money(totals.donation),
        contract: money(totals.contract),
      },
      months: months.map((m, i) => ({
        month: String(i + 1).padStart(2, '0'),
        revenue: money(m.revenue),
        expense: money(m.expense),
        donation: money(m.donation),
      })),
      byCategory: [...categories.entries()]
        .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
        .map(([key, total]) => {
          const [kind, category] = key.split(':') as [FinanceKind, FinanceCategory];
          return { kind, category, total: money(total) };
        }),
      donations: {
        person: { count: donations.person.count, total: money(donations.person.total) },
        organization: {
          count: donations.organization.count,
          total: money(donations.organization.total),
        },
      },
      suppliers: [...suppliers.entries()]
        .sort((a, b) => (b[1].total > a[1].total ? 1 : b[1].total < a[1].total ? -1 : 0))
        .slice(0, 10)
        .map(([name, s]) => ({ name, total: money(s.total), count: s.count })),
    };
    return summary;
  }

  // ───────────────────────── Público ─────────────────────────

  app.get(
    '/finance/entries',
    {
      config: { access: 'public' },
      schema: {
        tags: ['transparencia'],
        summary: 'Entradas confirmadas (e anuladas, com o motivo), mais recentes primeiro',
        querystring: financeListQuerySchema,
        response: { 200: financeEntryPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const { kind, year, limit, cursor } = request.query;
      const rows = await db.financeEntry.findMany({
        where: {
          AND: [
            visible,
            kind ? { kind } : {},
            year ? { occurredOn: yearRange(year) } : {},
            afterCursor(cursor),
          ],
        },
        select,
        orderBy: [...order],
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      reply.header('cache-control', 'public, max-age=60');
      return {
        data: page.map(toPublic),
        nextCursor: rows.length > limit && page.at(-1) ? encodeCursor(page.at(-1) as Row) : null,
      };
    },
  );

  app.get(
    '/finance/summary',
    {
      config: { access: 'public' },
      schema: {
        tags: ['transparencia'],
        summary: 'Resumo de um ano: totais, por mês, por categoria, doações e fornecedores',
        querystring: financeSummaryQuerySchema,
        response: { 200: financeSummarySchema, ...errors },
      },
    },
    async (request, reply) => {
      const summary = await yearSummary(request.query.year);
      reply.header('cache-control', 'public, max-age=60');
      return summary;
    },
  );

  app.get(
    '/finance/entries.csv',
    {
      config: { access: 'public' },
      schema: {
        tags: ['transparencia'],
        summary: 'As entradas de um ano em CSV (confirmadas e anuladas, com o motivo)',
        querystring: financeSummaryQuerySchema,
      },
    },
    async (request, reply) => {
      const year = request.query.year ?? (await publishedYears())[0] ?? new Date().getUTCFullYear();
      const rows = await db.financeEntry.findMany({
        where: { AND: [visible, { occurredOn: yearRange(year) }] },
        select,
        orderBy: [{ occurredOn: 'asc' }, { id: 'asc' }],
      });
      const lines = [
        'date,kind,category,amount,currency,counterparty_kind,counterparty_name,description,document,status,void_reason',
        ...rows.map((row) => {
          const e = toPublic(row);
          return [
            e.date,
            e.kind,
            e.category ?? '',
            e.amount,
            e.currency,
            e.counterparty.kind ?? '',
            e.counterparty.name ?? '',
            e.description,
            e.document?.slug ?? '',
            e.status,
            e.voidReason ?? '',
          ]
            .map(csvField)
            .join(',');
        }),
      ];
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="transparencia-${year}.csv"`)
        .header('cache-control', 'public, max-age=60')
        .send(`${lines.join('\r\n')}\r\n`);
    },
  );

  app.get(
    '/finance/report.pdf',
    {
      // Gerar um PDF custa mais do que um JSON: limite próprio por IP (ADR-018).
      config: { access: 'public', rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['transparencia'],
        summary: 'Relatório de um ano em PDF (o mesmo resumo da página, etiquetado)',
        querystring: financeReportQuerySchema,
      },
    },
    async (request, reply) => {
      const summary = await yearSummary(request.query.year);
      const locale = reportLocale(request.query.locale, request.headers['accept-language']);
      const pdf = await renderPdf(
        financeReport(summary, { locale, webUrl: publicWebUrl, now: new Date(), demo: isDemo }),
      );
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', `inline; filename="transparencia-${summary.year}.pdf"`)
        .header('cache-control', 'public, max-age=60')
        .header('vary', 'accept-language')
        .send(pdf);
    },
  );

  // ───────────────────────── Gestão (finance:manage) ─────────────────────────

  const adminSchema = (summaryText: string) => ({
    tags: ['transparencia'],
    summary: summaryText,
    params: idParamsSchema,
    response: { 200: adminFinanceEntrySchema, ...errors },
  });

  app.get(
    '/admin/finance/entries',
    {
      config: { access: { permission: 'finance:manage' } },
      schema: {
        tags: ['transparencia'],
        summary: 'Todas as entradas: por confirmar, publicadas e anuladas',
        querystring: adminFinanceListQuerySchema,
        response: { 200: adminFinanceEntryPageSchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { status, kind, limit, cursor } = request.query;
      const rows = await db.financeEntry.findMany({
        where: {
          AND: [status ? { status } : {}, kind ? { kind } : {}, afterCursor(cursor)],
        },
        select,
        orderBy: [...order],
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      reply.header('cache-control', 'private, no-store');
      return {
        data: page.map((row) => toAdmin(row, p)),
        nextCursor: rows.length > limit && page.at(-1) ? encodeCursor(page.at(-1) as Row) : null,
      };
    },
  );

  app.get(
    '/admin/finance/entries/:id',
    {
      config: { access: { permission: 'finance:manage' } },
      schema: adminSchema('Uma entrada'),
    },
    async (request, reply) => {
      reply.header('cache-control', 'private, no-store');
      return toAdmin(await load(request.params.id), requirePrincipal(request));
    },
  );

  app.post(
    '/admin/finance/entries',
    {
      config: { access: { permission: 'finance:manage' } },
      schema: {
        tags: ['transparencia'],
        summary: 'Lançar uma entrada (fica por confirmar por outra pessoa)',
        body: financeEntryCreateSchema,
        response: { 201: adminFinanceEntrySchema, ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const { document, date, counterpartyName, ...rest } = request.body;
      const docId = await documentId(document);
      const id = await db.$transaction(async (tx) => {
        const row = await tx.financeEntry.create({
          data: {
            ...rest,
            counterpartyName: counterpartyName || null,
            occurredOn: new Date(`${date}T00:00:00Z`),
            documentId: docId ?? null,
            preparedById: p.userId,
            isDemo,
          },
          select,
        });
        await audit(tx, request, p.userId, 'finance.create', row.id, null, auditView(row));
        return row.id;
      });
      return reply.status(201).send(toAdmin(await load(id), p));
    },
  );

  app.patch(
    '/admin/finance/entries/:id',
    {
      config: { access: { permission: 'finance:manage' } },
      schema: {
        ...adminSchema('Editar uma entrada por confirmar (quem edita passa a ter preparado)'),
        body: financeEntryUpdateSchema,
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'pending') throw conflict('locked');
      const body = request.body;
      // As regras de vários campos com o que já estava (as mesmas da criação).
      const merged = financeEntryCreateSchema.safeParse({
        kind: body.kind ?? before.kind,
        category: body.category !== undefined ? body.category : before.category,
        date: body.date ?? day(before.occurredOn),
        amount: body.amount ?? before.amount.toFixed(2),
        counterpartyKind:
          body.counterpartyKind !== undefined ? body.counterpartyKind : before.counterpartyKind,
        counterpartyName:
          body.counterpartyName !== undefined ? body.counterpartyName : before.counterpartyName,
        description: body.description ?? before.description,
        document: body.document !== undefined ? body.document : (before.document?.slug ?? null),
      });
      if (!merged.success) {
        const issues: ErrorDetail[] = merged.error.issues.map((i) => ({
          path: `body.${i.path.join('.')}`,
          issue: 'invalid',
        }));
        throw new ApiHttpError('VALIDATION_ERROR', issues);
      }
      const d = merged.data;
      const docId = body.document !== undefined ? await documentId(body.document) : undefined;
      const after = await db.$transaction(async (tx) => {
        const { count } = await tx.financeEntry.updateMany({
          where: { id: before.id, status: 'pending' },
          data: {
            kind: d.kind,
            category: d.category,
            occurredOn: new Date(`${d.date}T00:00:00Z`),
            amount: d.amount,
            counterpartyKind: d.counterpartyKind,
            counterpartyName: d.counterpartyName || null,
            description: d.description,
            ...(docId !== undefined && { documentId: docId }),
            preparedById: p.userId,
          },
        });
        if (count === 0) throw conflict('locked');
        const row = await tx.financeEntry.findUniqueOrThrow({ where: { id: before.id }, select });
        await audit(
          tx,
          request,
          p.userId,
          'finance.update',
          before.id,
          auditView(before),
          auditView(row),
        );
        return row;
      });
      return toAdmin(after, p);
    },
  );

  app.post(
    '/admin/finance/entries/:id/confirm',
    {
      config: { access: { permission: 'finance:manage' } },
      schema: adminSchema(
        'Confirmar e publicar (quem preparou não pode confirmar: CONFLICT `same_person`)',
      ),
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'pending') throw conflict('already_confirmed');
      if (before.preparedById === p.userId) throw conflict('same_person');
      const now = new Date();
      await db.$transaction(async (tx) => {
        const { count } = await tx.financeEntry.updateMany({
          where: { id: before.id, status: 'pending', NOT: { preparedById: p.userId } },
          data: { status: 'published', confirmedById: p.userId, confirmedAt: now },
        });
        if (count === 0) throw conflict('already_confirmed');
        await audit(
          tx,
          request,
          p.userId,
          'finance.confirm',
          before.id,
          { status: 'pending' },
          { status: 'published' },
        );
      });
      return toAdmin(await load(before.id), p);
    },
  );

  app.post(
    '/admin/finance/entries/:id/void',
    {
      config: { access: { permission: 'finance:manage' } },
      schema: {
        ...adminSchema('Anular uma entrada publicada (fica visível, com o motivo)'),
        body: financeVoidSchema,
      },
    },
    async (request) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'published') throw conflict('not_published');
      const { reason } = request.body;
      await db.$transaction(async (tx) => {
        const { count } = await tx.financeEntry.updateMany({
          where: { id: before.id, status: 'published' },
          data: {
            status: 'voided',
            voidedById: p.userId,
            voidedAt: new Date(),
            voidReason: reason,
          },
        });
        if (count === 0) throw conflict('not_published');
        await audit(
          tx,
          request,
          p.userId,
          'finance.void',
          before.id,
          { status: 'published' },
          { status: 'voided', reason },
        );
      });
      return toAdmin(await load(before.id), p);
    },
  );

  app.delete(
    '/admin/finance/entries/:id',
    {
      config: { access: { permission: 'finance:manage' } },
      schema: {
        tags: ['transparencia'],
        summary: 'Apagar uma entrada por confirmar (publicada: CONFLICT `locked`; anula-se)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const p = requirePrincipal(request);
      const before = await load(request.params.id);
      if (before.status !== 'pending') throw conflict('locked');
      await db.$transaction(async (tx) => {
        const { count } = await tx.financeEntry.deleteMany({
          where: { id: before.id, status: 'pending' },
        });
        if (count === 0) throw conflict('locked');
        await audit(tx, request, p.userId, 'finance.delete', before.id, auditView(before), null);
      });
      return reply.status(204).send(null);
    },
  );
};
