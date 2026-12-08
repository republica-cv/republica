import { indicatorCsvUrl } from '@republica/api-client';
import {
  formatDate,
  formatIndicatorValue,
  formatPeriod,
  indicatorChange,
} from '@republica/localization/format';
import {
  INDICATOR_THEMES,
  type Indicator,
  type IndicatorSummary,
  type IndicatorTheme,
} from '@republica/validation';
import { useRouter } from 'expo-router';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  WifiOff,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useLocale, useTranslations } from 'use-intl';
import { config } from '@/lib/config';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Button } from './button';
import { ShareButton } from './share';
import { Body, Editorial, Heading } from './text';

/** Observatório no telemóvel (entrega 3.1d): `/dados` e `/dados/<slug>`. */
export const indicatorPath = (slug: string) => `/dados/${slug}` as const;

type Shape = Pick<IndicatorSummary, 'frequency' | 'decimals' | 'unit'>;

function useFormat() {
  const t = useTranslations('observatory');
  const locale = useLocale();
  const quarter = (style: 'long' | 'short') => (q: number, year: number) =>
    t(`quarter.${style}`, { quarter: q, year });
  return {
    period: (i: Shape, period: string, style: 'long' | 'short' = 'long') =>
      formatPeriod(period, i.frequency, locale, { style, quarter: quarter(style) }),
    value: (i: Shape, value: number) => formatIndicatorValue(value, i.decimals, i.unit, locale),
    change: (i: IndicatorSummary) =>
      indicatorChange(i, locale, { pp: t('pp'), quarter: quarter('long') }),
  };
}

function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[2],
      }}
    >
      {children}
    </View>
  );
}

/** Sem rede: a cópia guardada no dispositivo, com a data. */
function OfflineNote({ since }: { since: string | null }) {
  const t = useTranslations('observatory');
  const locale = useLocale();
  const { colors } = useTheme();
  if (!since) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}
    >
      <WifiOff color={colors['text-secondary']} size={18} aria-hidden />
      <Body size="body-sm" muted style={{ flex: 1 }}>
        {t('offline', { date: formatDate(since, locale) ?? '' })}
      </Body>
    </View>
  );
}

const ICON = { up: ArrowUpRight, down: ArrowDownRight, same: ArrowRight } as const;

/** Variação face ao período anterior, em texto neutro (a cor não julga). */
function Change({ i }: { i: IndicatorSummary }) {
  const t = useTranslations('observatory');
  const { colors } = useTheme();
  const c = useFormat().change(i);
  if (!c) return null;
  const Icon = ICON[c.direction];
  return (
    <View style={{ flexDirection: 'row', gap: space[1], alignItems: 'center' }}>
      <Icon color={colors['text-secondary']} size={16} aria-hidden />
      <Body size="body-sm" muted style={{ flex: 1 }}>
        {t('change', { direction: c.direction, amount: c.amount, period: c.period })}
      </Body>
    </View>
  );
}

/**
 * Linha de tendência (decorativa: os valores estão na lista por baixo, que o leitor de
 * ecrã lê). Uma só cor, linha de 2px, ponto no último valor.
 */
export function Sparkline({ values }: { values: readonly number[] }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const height = 56;
  const pad = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) =>
    values.length <= 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (values.length - 1);
  const y = (v: number) => pad + (max === min ? 0.5 : (max - v) / (max - min)) * (height - 2 * pad);
  const last = values.length - 1;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height }}
    >
      {width > 0 && values.length > 0 && (
        <Svg width={width} height={height}>
          <Polyline
            points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
            fill="none"
            stroke={colors['chart-series']}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <Circle
            cx={x(last)}
            cy={y(values[last] ?? 0)}
            r={4}
            fill={colors['chart-series']}
            stroke={colors.surface}
            strokeWidth={2}
          />
        </Svg>
      )}
    </View>
  );
}

/** Um indicador na lista: valor mais recente, período, variação e fonte. */
export function IndicatorItem({ i }: { i: IndicatorSummary }) {
  const t = useTranslations('observatory');
  const f = useFormat();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={i.title}
      onPress={() => router.push(indicatorPath(i.slug))}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card>
        <Heading level="h6">{i.title}</Heading>
        {i.latest && (
          <>
            <Heading level="h4">{f.value(i, i.latest.value)}</Heading>
            <Body size="caption" muted>
              {t('latest', { period: f.period(i, i.latest.period) })}
            </Body>
          </>
        )}
        <Change i={i} />
        <Body size="caption" muted>
          {t('source')}: {i.source.name}
        </Body>
      </Card>
    </Pressable>
  );
}

/** Indicadores por tema, pela ordem da especificação. */
export function IndicatorList({
  indicators,
  offlineSince,
}: {
  indicators: IndicatorSummary[];
  offlineSince: string | null;
}) {
  const t = useTranslations('observatory');
  const byTheme = new Map<IndicatorTheme, IndicatorSummary[]>();
  for (const i of indicators) byTheme.set(i.theme, [...(byTheme.get(i.theme) ?? []), i]);
  return (
    <View style={{ gap: space[6] }}>
      <OfflineNote since={offlineSince} />
      {INDICATOR_THEMES.filter((th) => byTheme.has(th)).map((th) => (
        <View key={th} style={{ gap: space[3] }}>
          <Heading level="h5">{t(`themes.${th}`)}</Heading>
          {(byTheme.get(th) ?? []).map((i) => (
            <IndicatorItem key={i.id} i={i} />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * Um indicador: valor em destaque e variação, tendência, todos os valores (lista que o
 * leitor de ecrã lê), fonte, metodologia, última atualização, CSV e partilhar.
 */
export function IndicatorDetail({
  indicator: i,
  offlineSince,
}: {
  indicator: Indicator;
  offlineSince: string | null;
}) {
  const t = useTranslations('observatory');
  const f = useFormat();
  const locale = useLocale();
  const { colors } = useTheme();
  return (
    <ScrollView contentContainerStyle={{ padding: space[4], gap: space[6] }}>
      <OfflineNote since={offlineSince} />
      <View style={{ gap: space[2] }}>
        <Body size="caption" strong muted>
          {t(`themes.${i.theme}`)} · {t(`frequency.${i.frequency}`)}
        </Body>
        <Editorial>{i.title}</Editorial>
        {i.description && <Body muted>{i.description}</Body>}
        {i.isDemo && (
          <Body size="body-sm" style={{ color: colors.warning }}>
            {t('demo')}
          </Body>
        )}
      </View>

      {i.latest && (
        <Card>
          <Body style={{ fontSize: 40, lineHeight: 46 }} strong>
            {f.value(i, i.latest.value)}
          </Body>
          <Body size="body-sm" muted>
            {t('latest', { period: f.period(i, i.latest.period) })}
          </Body>
          <Change i={i} />
          <Sparkline values={i.values.map((v) => v.value)} />
        </Card>
      )}

      <View style={{ gap: space[2] }}>
        <Heading level="h5">{t('values')}</Heading>
        {[...i.values].reverse().map((v) => {
          const period = f.period(i, v.period);
          const value = f.value(i, v.value);
          return (
            <View
              key={v.period}
              accessible
              accessibilityLabel={`${period}: ${value}${v.note ? ` (${v.note})` : ''}`}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: space[3],
                minHeight: touchMin,
                alignItems: 'center',
                borderBottomColor: colors.border,
                borderBottomWidth: 1,
              }}
            >
              <View style={{ flex: 1 }}>
                <Body>{period}</Body>
                {v.note && (
                  <Body size="caption" muted>
                    {v.note}
                  </Body>
                )}
              </View>
              <Body strong>{value}</Body>
            </View>
          );
        })}
      </View>

      <View style={{ gap: space[2] }}>
        <Heading level="h5">{t('source')}</Heading>
        <Pressable
          accessibilityRole="link"
          hitSlop={8}
          onPress={() => void Linking.openURL(i.source.url)}
          style={{ flexDirection: 'row', gap: space[1], alignItems: 'center', minHeight: touchMin }}
        >
          <Body strong style={{ color: colors['accent-secondary'], flexShrink: 1 }}>
            {t('sourceLink', { name: i.source.name })}
          </Body>
          <ExternalLink color={colors['accent-secondary']} size={16} aria-hidden />
        </Pressable>
        <Body size="body-sm" muted>
          {t('updated', { date: formatDate(i.updatedAt, locale) ?? '' })}
        </Body>
      </View>

      <View style={{ gap: space[2] }}>
        <Heading level="h5">{t('methodology')}</Heading>
        <Body>{i.methodology}</Body>
      </View>

      <View style={{ gap: space[3] }}>
        <Button
          label={t('csv')}
          variant="secondary"
          onPress={() => void Linking.openURL(indicatorCsvUrl(config.apiUrl, i.slug))}
        />
        <ShareButton target={{ kind: 'indicator', slug: i.slug }} title={i.title} />
      </View>
    </ScrollView>
  );
}
