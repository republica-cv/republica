import {
  formatIndicatorValue,
  formatPeriod,
  indicatorChange,
} from '@republica/localization/format';
import { indicatorChart, type ChartPoint, type ChartTick } from '@republica/ui';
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

/** Variação face ao valor anterior (texto neutro; numa percentagem, em pontos percentuais). */
export const change = (i: IndicatorSummary, locale: string, text: ObservatoryText) =>
  indicatorChange(i, locale, { pp: text.pp, quarter: (q, y) => text.quarter('long', q, y) });

/** Pontos e escala do gráfico, já formatados no idioma de quem lê. */
export const chartData = (
  i: Shape & { values: IndicatorValue[] },
  locale: string,
  text: ObservatoryText,
): { points: ChartPoint[]; ticks: ChartTick[] } => indicatorChart(i, locale, text.quarter);
