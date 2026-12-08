import { formatIndicatorValue, formatPeriod } from '@republica/localization/format';
import { niceScale, type ChartPoint, type ChartTick } from '@republica/ui';
import {
  INDICATOR_THEMES,
  type IndicatorSummary,
  type IndicatorTheme,
  type IndicatorValue,
} from '@republica/validation';

/** Observatório (3.1): `/dados` e `/dados/<slug>`, com o tema escolhido no URL. */
export const OBSERVATORY_PATH = '/dados';
export const indicatorPath = (slug: string) => `${OBSERVATORY_PATH}/${slug}`;

export const isTheme = (value: string | undefined): value is IndicatorTheme =>
  (INDICATOR_THEMES as readonly string[]).includes(value ?? '');

/** Traduções de que a formatação precisa (do namespace `observatory`). */
export interface ObservatoryText {
  quarter: (style: 'long' | 'short', quarter: number, year: number) => string;
  pp: string;
}

type Shape = Pick<IndicatorSummary, 'frequency' | 'decimals' | 'unit'>;

export function periodLabel(
  i: Shape,
  period: string,
  locale: string,
  text: ObservatoryText,
  style: 'long' | 'short' = 'long',
) {
  return formatPeriod(period, i.frequency, locale, {
    style,
    quarter: (q, y) => text.quarter(style, q, y),
  });
}

export const valueLabel = (i: Shape, value: number, locale: string) =>
  formatIndicatorValue(value, i.decimals, i.unit, locale);

/**
 * Variação face ao valor anterior, sem juízo (subir não é bom nem mau em si: depende do
 * indicador). Numa percentagem, a diferença é em pontos percentuais.
 */
export function change(i: IndicatorSummary, locale: string, text: ObservatoryText) {
  if (!i.latest || !i.previous) return null;
  const diff = i.latest.value - i.previous.value;
  const rounded = Number(diff.toFixed(i.decimals));
  return {
    direction: rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'same',
    amount: formatIndicatorValue(
      Math.abs(rounded),
      i.decimals,
      i.unit === '%' ? text.pp : i.unit,
      locale,
    ),
    period: periodLabel(i, i.previous.period, locale, text),
  } as const;
}

/** Pontos e escala do gráfico, já formatados no idioma de quem lê. */
export function chartData(
  i: Shape & { values: IndicatorValue[] },
  locale: string,
  text: ObservatoryText,
): { points: ChartPoint[]; ticks: ChartTick[] } {
  const points = i.values.map((v) => ({
    key: v.period,
    label: periodLabel(i, v.period, locale, text),
    short: periodLabel(i, v.period, locale, text, 'short'),
    value: v.value,
    display: valueLabel(i, v.value, locale),
    note: v.note,
  }));
  const { ticks } = niceScale(i.values.map((v) => v.value));
  // As marcas do eixo com as casas de que precisam (2,5 não passa a 3).
  const tickDecimals = Math.max(0, ...ticks.map((t) => (String(t).split('.')[1] ?? '').length));
  return {
    points,
    ticks: ticks.map((value) => ({
      value,
      label: new Intl.NumberFormat(locale, {
        minimumFractionDigits: tickDecimals,
        maximumFractionDigits: tickDecimals,
      }).format(value),
    })),
  };
}
