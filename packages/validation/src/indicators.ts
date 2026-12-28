import { z } from 'zod';
import { idSchema, slugSchema } from './common';

/**
 * Observatório (entrega 3.1, especificação §18): indicadores com valor atual, histórico,
 * fonte, metodologia e data. **Nunca números sem fonte:** fonte (nome e página https) e
 * metodologia são obrigatórias desde o rascunho, e só se publica com pelo menos um valor.
 * Gerem-nos editores e analistas (`data:manage`).
 */

export const INDICATOR_THEMES = [
  'population',
  'employment',
  'unemployment',
  'inflation',
  'debt',
  'budget',
  'education',
  'health',
  'housing',
  'energy',
  'water',
  'agriculture',
  'fisheries',
  'tourism',
  'productivity',
  'environment',
] as const;
export const indicatorThemeSchema = z.enum(INDICATOR_THEMES);
export type IndicatorTheme = z.infer<typeof indicatorThemeSchema>;

export const INDICATOR_FREQUENCIES = ['year', 'quarter', 'month'] as const;
export const indicatorFrequencySchema = z.enum(INDICATOR_FREQUENCIES);
export type IndicatorFrequency = z.infer<typeof indicatorFrequencySchema>;

export const INDICATOR_STATUSES = ['draft', 'published', 'archived'] as const;
export const indicatorStatusSchema = z.enum(INDICATOR_STATUSES);
export type IndicatorStatus = z.infer<typeof indicatorStatusSchema>;

export const INDICATOR_TITLE_MAX = 200;
export const INDICATOR_DESCRIPTION_MAX = 2000;
export const INDICATOR_UNIT_MAX = 40;
export const INDICATOR_SOURCE_NAME_MAX = 200;
export const INDICATOR_SOURCE_URL_MAX = 500;
export const INDICATOR_METHODOLOGY_MIN = 20;
export const INDICATOR_METHODOLOGY_MAX = 4000;
export const INDICATOR_NOTE_MAX = 300;
export const INDICATOR_DECIMALS_MAX = 6;
/** Valores por indicador (ex.: 50 anos de dados mensais). */
export const INDICATOR_VALUES_MAX = 600;
/** Maior valor absoluto aceite (cabe em DECIMAL(20,6)). */
export const INDICATOR_VALUE_ABS_MAX = 1e13;

// ───────────────────────── Períodos ─────────────────────────

const PERIOD_PATTERN: Record<IndicatorFrequency, RegExp> = {
  year: /^(\d{4})$/,
  quarter: /^(\d{4})-T([1-4])$/,
  month: /^(\d{4})-(0[1-9]|1[0-2])$/,
};

/**
 * Período de um valor, conforme a frequência do indicador: `2024` (ano), `2024-T2`
 * (trimestre) ou `2024-03` (mês). Devolve o ano e o mês em que começa; null se não
 * tiver a forma certa ou estiver fora de 1900–2100.
 */
export function parsePeriod(
  period: string,
  frequency: IndicatorFrequency,
): { year: number; month: number } | null {
  const match = PERIOD_PATTERN[frequency].exec(period);
  if (!match) return null;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return null;
  const part = Number(match[2] ?? 1);
  const month = frequency === 'quarter' ? (part - 1) * 3 + 1 : part;
  return { year, month };
}

/** O contrário de `parsePeriod`: início do período (ano e mês) → texto do período. */
export function periodKey(year: number, month: number, frequency: IndicatorFrequency): string {
  if (frequency === 'year') return String(year);
  if (frequency === 'quarter') return `${year}-T${Math.floor((month - 1) / 3) + 1}`;
  return `${year}-${String(month).padStart(2, '0')}`;
}

const periodSchema = z.string().trim().min(4).max(7);

// ───────────────────────── Público ─────────────────────────

export const indicatorValueSchema = z.object({
  period: periodSchema,
  value: z.number(),
  note: z.string().nullable(),
});
export type IndicatorValue = z.infer<typeof indicatorValueSchema>;

const isoDateTime = z.iso.datetime({ offset: true });

/** Um indicador na lista: o valor atual e o anterior (para a variação), sem o histórico. */
export const indicatorSummarySchema = z.object({
  id: idSchema,
  slug: slugSchema,
  theme: indicatorThemeSchema,
  title: z.string(),
  description: z.string().nullable(),
  unit: z.string(),
  decimals: z.number().int().min(0).max(INDICATOR_DECIMALS_MAX),
  frequency: indicatorFrequencySchema,
  source: z.object({ name: z.string(), url: z.url() }),
  methodology: z.string(),
  latest: indicatorValueSchema.nullable(),
  previous: indicatorValueSchema.nullable(),
  valuesCount: z.number().int().min(0),
  /** Última atualização (do indicador ou de um valor). */
  updatedAt: isoDateTime,
  publishedAt: isoDateTime.nullable(),
  isDemo: z.boolean(),
});
export type IndicatorSummary = z.infer<typeof indicatorSummarySchema>;

/** Um indicador com o histórico (do mais antigo para o mais recente). */
export const indicatorSchema = indicatorSummarySchema.extend({
  values: z.array(indicatorValueSchema),
});
export type Indicator = z.infer<typeof indicatorSchema>;

export const indicatorListSchema = z.object({ data: z.array(indicatorSummarySchema) });
export type IndicatorList = z.infer<typeof indicatorListSchema>;
export const indicatorListQuerySchema = z.object({ theme: indicatorThemeSchema.optional() });
export type IndicatorListQuery = z.infer<typeof indicatorListQuerySchema>;
export const indicatorParamsSchema = z.object({ slug: slugSchema });
/** Relatório de um indicador em PDF (ADR-018). Um idioma sem tradução nossa cai no português. */
export const indicatorReportQuerySchema = z.object({ locale: z.string().max(16).optional() });

// ───────────────────────── Gestão (data:manage) ─────────────────────────

const indicatorFields = {
  theme: indicatorThemeSchema,
  title: z.string().trim().min(1).max(INDICATOR_TITLE_MAX),
  description: z.string().trim().max(INDICATOR_DESCRIPTION_MAX),
  unit: z.string().trim().min(1).max(INDICATOR_UNIT_MAX),
  decimals: z.number().int().min(0).max(INDICATOR_DECIMALS_MAX),
  frequency: indicatorFrequencySchema,
  sourceName: z.string().trim().min(2).max(INDICATOR_SOURCE_NAME_MAX),
  sourceUrl: z.url({ protocol: /^https$/ }).max(INDICATOR_SOURCE_URL_MAX),
  methodology: z.string().trim().min(INDICATOR_METHODOLOGY_MIN).max(INDICATOR_METHODOLOGY_MAX),
};

/** Criar em rascunho: a fonte e a metodologia entram logo (nunca números sem fonte). */
export const indicatorCreateSchema = z.object({
  ...indicatorFields,
  description: indicatorFields.description.optional(),
  decimals: indicatorFields.decimals.default(1),
  frequency: indicatorFields.frequency.default('year'),
});
export type IndicatorCreate = z.input<typeof indicatorCreateSchema>;

/** Editar (a frequência só muda enquanto não houver valores). Texto vazio retira a descrição. */
export const indicatorUpdateSchema = z
  .object(indicatorFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' });
export type IndicatorUpdate = z.infer<typeof indicatorUpdateSchema>;

/**
 * Substituir todos os valores (o histórico inteiro, como numa importação de CSV). O
 * período tem de ter a forma da frequência do indicador (verificado na API).
 */
export const indicatorValuesPutSchema = z.object({
  values: z
    .array(
      z.object({
        period: periodSchema,
        value: z
          .number()
          .refine((n) => Number.isFinite(n) && Math.abs(n) < INDICATOR_VALUE_ABS_MAX, {
            message: 'Valor fora do intervalo.',
          }),
        note: z.string().trim().max(INDICATOR_NOTE_MAX).optional(),
      }),
    )
    .max(INDICATOR_VALUES_MAX)
    .superRefine((values, ctx) => {
      const seen = new Set<string>();
      values.forEach((v, i) => {
        if (seen.has(v.period)) {
          ctx.addIssue({ code: 'custom', path: [i, 'period'], message: 'Período repetido.' });
        }
        seen.add(v.period);
      });
    }),
});
export type IndicatorValuesPut = z.input<typeof indicatorValuesPutSchema>;

const adminFields = { status: indicatorStatusSchema, createdAt: isoDateTime };
/** Na lista do painel: sem o histórico. */
export const adminIndicatorSummarySchema = indicatorSummarySchema.extend(adminFields);
export type AdminIndicatorSummary = z.infer<typeof adminIndicatorSummarySchema>;
export const adminIndicatorSchema = indicatorSchema.extend(adminFields);
export type AdminIndicator = z.infer<typeof adminIndicatorSchema>;
export const adminIndicatorListSchema = z.object({ data: z.array(adminIndicatorSummarySchema) });
export const adminIndicatorListQuerySchema = z.object({
  status: indicatorStatusSchema.optional(),
  theme: indicatorThemeSchema.optional(),
});
export type AdminIndicatorListQuery = z.infer<typeof adminIndicatorListQuerySchema>;
