import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { pageSchema } from './content';

/**
 * Transparência (entrega 3.2, especificação §17): receitas, despesas, doações e
 * contratos, em CVE. Só ficam públicas depois de **confirmadas por uma segunda pessoa**
 * com `finance:manage` (quatro olhos). **Sem nomes de pessoas:** as doações nunca levam
 * nome (só particular ou empresa) e as pessoas singulares aparecem só como tal; as
 * organizações que recebem aparecem com o nome. Anular deixa a entrada visível com o
 * motivo.
 *
 * Cada organização tem as suas contas, e a plataforma REPÚBLICA as dela (ADR-019, 3B.9a).
 * Nos partidos, a API avisa quando uma entrada passa um limite da lei (Lei n.º 102/V/99) e
 * só a grava com a confirmação de quem lança (`acknowledgeLaw`). Nunca bloqueia.
 */

export const FINANCE_KINDS = ['revenue', 'expense', 'donation', 'contract'] as const;
export const financeKindSchema = z.enum(FINANCE_KINDS);
export type FinanceKind = z.infer<typeof financeKindSchema>;

export const FINANCE_CATEGORIES = [
  'membership_fees',
  'public_funding',
  'events',
  'sales',
  'communication',
  'travel',
  'staff',
  'rent',
  'services',
  'equipment',
  'other',
] as const;
export const financeCategorySchema = z.enum(FINANCE_CATEGORIES);
export type FinanceCategory = z.infer<typeof financeCategorySchema>;

/** Categorias de cada tipo (as doações não têm categoria). */
export const FINANCE_CATEGORIES_BY_KIND: Record<FinanceKind, readonly FinanceCategory[]> = {
  revenue: ['membership_fees', 'public_funding', 'events', 'sales', 'other'],
  expense: ['events', 'communication', 'travel', 'staff', 'rent', 'services', 'equipment', 'other'],
  contract: [
    'events',
    'communication',
    'travel',
    'staff',
    'rent',
    'services',
    'equipment',
    'other',
  ],
  donation: [],
};

/** Anónimo só nas doações (3B.9a). */
export const FINANCE_COUNTERPARTIES = ['organization', 'person', 'anonymous'] as const;
export const financeCounterpartySchema = z.enum(FINANCE_COUNTERPARTIES);
export type FinanceCounterparty = z.infer<typeof financeCounterpartySchema>;

/** Como entrou ou saiu o dinheiro (3B.9a). Banco: transferência, depósito, cheque ou cartão. */
export const FINANCE_PAYMENT_METHODS = ['bank', 'cash', 'other'] as const;
export const financePaymentMethodSchema = z.enum(FINANCE_PAYMENT_METHODS);
export type FinancePaymentMethod = z.infer<typeof financePaymentMethodSchema>;

/**
 * Limites da lei dos partidos (Lei n.º 102/V/99), em CVE. Só se verificam nos partidos.
 * Como as doações não guardam quem doou, os limites «por doador» verificam-se em cada entrada.
 */
export const FINANCE_LAW = {
  /** Art. 24.º, n.º 5: acima deste valor, só em moeda escritural (banco). */
  bankAbove: 10_000,
  /** Art. 24.º, n.º 3: por pessoa singular. */
  personMax: 500_000,
  /** Art. 24.º, n.º 4: por doador anónimo. */
  anonymousMax: 100_000,
  /** Art. 24.º, n.º 4: as anónimas, em percentagem das receitas do ano. */
  anonymousSharePercent: 2,
  /** Art. 24.º, n.º 2: as de pessoas coletivas, em percentagem das receitas do ano. */
  organizationSharePercent: 10,
} as const;

/**
 * Avisos da lei (3B.9a), com o artigo de cada um:
 * - `cash_over_limit`: doação acima de 10 000$00 que não entrou pelo banco (art. 24.º, n.º 5);
 * - `person_over_limit`: doação de uma pessoa acima de 500 000$00 (art. 24.º, n.º 3);
 * - `anonymous_over_limit`: doação anónima acima de 100 000$00 (art. 24.º, n.º 4);
 * - `anonymous_over_share`: as anónimas passam 2% das receitas do ano (art. 24.º, n.º 4);
 * - `organization_over_share`: as de pessoas coletivas passam 10% das receitas do ano
 *   (art. 24.º, n.º 2);
 * - `cash_expense`: despesa paga em numerário, quando a lei pede a conta bancária
 *   (art. 32.º, n.º 2).
 */
export const FINANCE_LAW_WARNINGS = [
  'cash_over_limit',
  'person_over_limit',
  'anonymous_over_limit',
  'anonymous_over_share',
  'organization_over_share',
  'cash_expense',
] as const;
export const financeLawWarningSchema = z.enum(FINANCE_LAW_WARNINGS);
export type FinanceLawWarning = z.infer<typeof financeLawWarningSchema>;

export const FINANCE_STATUSES = ['pending', 'published', 'voided'] as const;
export const financeStatusSchema = z.enum(FINANCE_STATUSES);
export type FinanceStatus = z.infer<typeof financeStatusSchema>;

export const FINANCE_CURRENCY = 'CVE';
export const FINANCE_DESCRIPTION_MAX = 1000;
export const FINANCE_COUNTERPARTY_MAX = 200;
export const FINANCE_VOID_REASON_MAX = 500;

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });
/** Valor em CVE com até 2 casas, sempre positivo ("1500" ou "1500.50"). */
export const financeAmountSchema = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/)
  .refine((v) => Number(v) > 0, { message: 'O valor tem de ser positivo.' });

// ───────────────────────── Público ─────────────────────────

export const financeEntrySchema = z.object({
  id: idSchema,
  kind: financeKindSchema,
  category: financeCategorySchema.nullable(),
  /** Data do movimento (AAAA-MM-DD). */
  date: isoDate,
  /** Valor com 2 casas ("1500.00"). */
  amount: z.string(),
  currency: z.literal(FINANCE_CURRENCY),
  counterparty: z.object({
    kind: financeCounterpartySchema.nullable(),
    /** Só organizações (nunca pessoas nem doadores). */
    name: z.string().nullable(),
  }),
  /** Como entrou ou saiu (vazio nas entradas de antes da 3B.9a). */
  paymentMethod: financePaymentMethodSchema.nullable(),
  description: z.string(),
  document: z.object({ slug: slugSchema, title: z.string() }).nullable(),
  status: z.enum(['published', 'voided']),
  voidReason: z.string().nullable(),
  voidedAt: isoDateTime.nullable(),
  publishedAt: isoDateTime,
  isDemo: z.boolean(),
});
export type FinanceEntry = z.infer<typeof financeEntrySchema>;
export const financeEntryPageSchema = pageSchema(financeEntrySchema);

/** As contas de uma organização verificada; sem ela, as da plataforma REPÚBLICA (3B.9a). */
const ownerQuery = { organization: slugSchema.optional() };

export const financeListQuerySchema = paginationQuerySchema.extend({
  ...ownerQuery,
  kind: financeKindSchema.optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export type FinanceListQuery = z.infer<typeof financeListQuerySchema>;

const total = z.string();

/** Resumo de um ano: só entradas publicadas (as anuladas não contam). */
export const financeSummarySchema = z.object({
  year: z.number().int(),
  currency: z.literal(FINANCE_CURRENCY),
  /** Anos com entradas publicadas (do mais recente para o mais antigo). */
  years: z.array(z.number().int()),
  totals: z.object({ revenue: total, expense: total, donation: total, contract: total }),
  /** Por mês (01 a 12), receitas, despesas e doações. */
  months: z.array(z.object({ month: z.string(), revenue: total, expense: total, donation: total })),
  byCategory: z.array(
    z.object({ kind: financeKindSchema, category: financeCategorySchema, total }),
  ),
  /** Doações por tipo de doador (nunca nomes). */
  donations: z.object({
    person: z.object({ count: z.number().int(), total }),
    organization: z.object({ count: z.number().int(), total }),
    anonymous: z.object({ count: z.number().int(), total }),
  }),
  /** Organizações que mais receberam em despesas e contratos (com o total). */
  suppliers: z.array(z.object({ name: z.string(), total, count: z.number().int() })),
});
export type FinanceSummary = z.infer<typeof financeSummarySchema>;

/** O texto de cada tipo de doador (`transparency.counterparty.*`): nunca o nome. */
export const FINANCE_DONOR_KEYS = {
  person: 'donorPerson',
  organization: 'donorOrganization',
  anonymous: 'donorAnonymous',
} as const satisfies Record<FinanceCounterparty, string>;

/** Os tipos de doador do resumo: as anónimas só aparecem quando as há (3B.9a). */
export const summaryDonors = (s: FinanceSummary): FinanceCounterparty[] =>
  FINANCE_COUNTERPARTIES.filter((k) => k !== 'anonymous' || s.donations.anonymous.count > 0);
export const financeSummaryQuerySchema = z.object({
  ...ownerQuery,
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
/** Relatório do ano em PDF (ADR-018). Um idioma sem tradução nossa cai no português. */
export const financeReportQuerySchema = financeSummaryQuerySchema.extend({
  locale: z.string().max(16).optional(),
});

// ───────────────────────── Gestão (finance:manage) ─────────────────────────

/** Regras que dependem de vários campos (as mesmas da base de dados). */
function entryIssues(
  v: {
    kind?: FinanceKind | undefined;
    category?: FinanceCategory | null | undefined;
    counterpartyKind?: FinanceCounterparty | null | undefined;
    counterpartyName?: string | null | undefined;
  },
  ctx: z.RefinementCtx,
) {
  if (!v.kind) return;
  if (v.counterpartyKind === 'anonymous' && v.kind !== 'donation') {
    ctx.addIssue({ code: 'custom', path: ['counterpartyKind'], message: 'Só nas doações.' });
  }
  if (v.kind === 'donation') {
    if (v.category) ctx.addIssue({ code: 'custom', path: ['category'], message: 'Sem categoria.' });
    if (!v.counterpartyKind) {
      ctx.addIssue({ code: 'custom', path: ['counterpartyKind'], message: 'Indique o tipo.' });
    }
    if (v.counterpartyName) {
      ctx.addIssue({ code: 'custom', path: ['counterpartyName'], message: 'Sem nome.' });
    }
    return;
  }
  if (!v.category || !FINANCE_CATEGORIES_BY_KIND[v.kind].includes(v.category)) {
    ctx.addIssue({ code: 'custom', path: ['category'], message: 'Categoria inválida.' });
  }
  if (v.counterpartyKind !== 'organization' && v.counterpartyName) {
    ctx.addIssue({ code: 'custom', path: ['counterpartyName'], message: 'Sem nome.' });
  }
  if (v.counterpartyKind === 'organization' && !v.counterpartyName) {
    ctx.addIssue({ code: 'custom', path: ['counterpartyName'], message: 'Indique o nome.' });
  }
}

const entryFields = {
  kind: financeKindSchema,
  category: financeCategorySchema.nullable(),
  date: isoDate,
  amount: financeAmountSchema,
  counterpartyKind: financeCounterpartySchema.nullable(),
  counterpartyName: z.string().trim().max(FINANCE_COUNTERPARTY_MAX).nullable(),
  paymentMethod: financePaymentMethodSchema.nullable(),
  description: z.string().trim().min(3).max(FINANCE_DESCRIPTION_MAX),
  /** Documento publicado de suporte (slug), opcional. */
  document: slugSchema.nullable(),
};

/**
 * Gravar apesar dos avisos da lei (nos partidos). Sem ele, a API responde CONFLICT com os
 * avisos (`path: "law"`); com ele, grava e regista-os na entrada e na auditoria.
 */
const acknowledgeLaw = z.boolean().optional();

export const financeEntryCreateSchema = z
  .object({
    ...entryFields,
    category: entryFields.category.default(null),
    counterpartyKind: entryFields.counterpartyKind.default(null),
    counterpartyName: entryFields.counterpartyName.default(null),
    paymentMethod: entryFields.paymentMethod.default(null),
    document: entryFields.document.default(null),
    acknowledgeLaw,
  })
  .superRefine(entryIssues);
export type FinanceEntryCreate = z.input<typeof financeEntryCreateSchema>;

/** Editar uma entrada por confirmar (quem edita passa a ser quem preparou). */
export const financeEntryUpdateSchema = z
  .object(entryFields)
  .partial()
  .extend({ acknowledgeLaw })
  .refine((v) => Object.keys(v).some((k) => k !== 'acknowledgeLaw'), {
    message: 'Indique pelo menos um campo.',
  });
export type FinanceEntryUpdate = z.infer<typeof financeEntryUpdateSchema>;

export const financeVoidSchema = z.object({
  /** Fica visível na entrada anulada. */
  reason: z.string().trim().min(5).max(FINANCE_VOID_REASON_MAX),
});
export type FinanceVoid = z.infer<typeof financeVoidSchema>;

export const adminFinanceEntrySchema = financeEntrySchema
  .omit({ status: true, publishedAt: true })
  .extend({
    status: financeStatusSchema,
    publishedAt: isoDateTime.nullable(),
    preparedBy: z.object({ name: z.string().nullable() }).nullable(),
    /** Os avisos da lei que quem lançou aceitou (nos partidos), para quem confirma ver. */
    lawWarnings: z.array(financeLawWarningSchema),
    confirmedBy: z.object({ name: z.string().nullable() }).nullable(),
    /** Quem pede pode confirmar (não foi quem preparou e está por confirmar). */
    canConfirm: z.boolean(),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  });
export type AdminFinanceEntry = z.infer<typeof adminFinanceEntrySchema>;
export const adminFinanceEntryPageSchema = pageSchema(adminFinanceEntrySchema);
export const adminFinanceListQuerySchema = paginationQuerySchema.extend({
  status: financeStatusSchema.optional(),
  kind: financeKindSchema.optional(),
});
export type AdminFinanceListQuery = z.infer<typeof adminFinanceListQuerySchema>;
