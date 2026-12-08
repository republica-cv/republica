import { formatIndicatorValue, formatPeriod } from '@republica/localization/format';
import type { IndicatorFrequency, IndicatorValue } from '@republica/validation';
import type { ChartPoint, ChartTick } from '../components/line-chart';
import { niceScale } from './chart';

/** Nome de um trimestre, das mensagens (o Intl não tem trimestres). */
export type QuarterLabel = (style: 'long' | 'short', quarter: number, year: number) => string;

interface Shape {
  frequency: IndicatorFrequency;
  decimals: number;
  unit: string;
  values: readonly IndicatorValue[];
}

/**
 * Pontos e escala do gráfico de um indicador (Observatório, 3.1), já formatados no idioma
 * de quem lê. Igual na web, no painel e no computador.
 */
export function indicatorChart(
  i: Shape,
  locale: string,
  quarter: QuarterLabel,
): { points: ChartPoint[]; ticks: ChartTick[] } {
  const period = (p: string, style: 'long' | 'short') =>
    formatPeriod(p, i.frequency, locale, { style, quarter: (q, y) => quarter(style, q, y) });
  const points = i.values.map((v) => ({
    key: v.period,
    label: period(v.period, 'long'),
    short: period(v.period, 'short'),
    value: v.value,
    display: formatIndicatorValue(v.value, i.decimals, i.unit, locale),
    note: v.note,
  }));
  const { ticks } = niceScale(i.values.map((v) => v.value));
  // As marcas do eixo com as casas de que precisam (2,5 não passa a 3).
  const decimals = Math.max(0, ...ticks.map((t) => (String(t).split('.')[1] ?? '').length));
  const format = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return { points, ticks: ticks.map((value) => ({ value, label: format.format(value) })) };
}
