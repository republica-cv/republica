import { financeReportUrl } from '@republica/api-client';
import { FIRST_ORGANIZATION_SLUG } from '@republica/deep-links';
import { formatAmount, formatDate } from '@republica/localization/format';
import {
  FINANCE_DONOR_KEYS,
  FINANCE_KINDS,
  summaryDonors,
  type FinanceEntry,
  type FinanceSummary,
} from '@republica/validation';
import type { ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { config } from '@/lib/config';
import { radius, space, useTheme } from '@/theme';
import { Button } from './button';
import { OfflineNote } from './offline-note';
import { Body, Heading } from './text';

/** Transparência no telemóvel (entrega 3.2d), aberta do Início. */
export const TRANSPARENCY_PATH = '/transparencia' as const;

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
        gap: space[1],
      }}
    >
      {children}
    </View>
  );
}

/**
 * Barras de grandeza: rótulo e valor em texto (o que o leitor de ecrã lê); a barra é
 * decorativa, numa só cor (`chart-series`).
 */
function Bars({
  items,
}: {
  items: { key: string; label: string; value: number; display: string }[];
}) {
  const { colors } = useTheme();
  const max = Math.max(0, ...items.map((i) => i.value));
  return (
    <View style={{ gap: space[3] }}>
      {items.map((i) => (
        <View
          key={i.key}
          accessible
          accessibilityLabel={`${i.label}: ${i.display}`}
          style={{ gap: space[1] }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}>
            <Body size="body-sm" style={{ flex: 1 }}>
              {i.label}
            </Body>
            <Body size="body-sm" strong>
              {i.display}
            </Body>
          </View>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ height: 10, backgroundColor: colors.border, borderRadius: 4 }}
          >
            <View
              style={{
                height: 10,
                borderRadius: 4,
                backgroundColor: colors['chart-series'],
                width: `${max > 0 ? Math.max(1, Math.round((i.value / max) * 100)) : 0}%`,
              }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Quem: organização com nome; doadores e pessoas singulares nunca. */
function useWho() {
  const t = useTranslations('transparency.counterparty');
  return (e: FinanceEntry) =>
    e.kind === 'donation'
      ? t(FINANCE_DONOR_KEYS[e.counterparty.kind ?? 'person'])
      : e.counterparty.kind === 'organization'
        ? (e.counterparty.name ?? t('organization'))
        : e.counterparty.kind === 'person'
          ? t('person')
          : t('none');
}

/**
 * O resumo do ano: totais, despesas por categoria, doações por tipo de doador e as
 * entradas mais recentes (anuladas com o motivo). Sem nomes de pessoas.
 */
export function TransparencySummary({
  summary: s,
  offlineSince,
  latest,
}: {
  summary: FinanceSummary;
  offlineSince: string | null;
  latest: FinanceEntry[] | undefined;
}) {
  const t = useTranslations('transparency');
  const locale = useLocale();
  const amount = (v: string) => formatAmount(v, locale);
  const who = useWho();
  const expenses = s.byCategory.filter((c) => c.kind === 'expense');
  return (
    <View style={{ gap: space[6] }}>
      <OfflineNote
        message={
          offlineSince ? t('offline', { date: formatDate(offlineSince, locale) ?? '' }) : null
        }
      />
      <View style={{ gap: space[3] }}>
        <Heading level="h5">{t('totals', { year: s.year })}</Heading>
        {FINANCE_KINDS.map((k) => (
          <Card key={k}>
            <Body size="body-sm" muted>
              {t(`kinds.${k}`)}
            </Body>
            <Heading level="h5">{amount(s.totals[k])}</Heading>
          </Card>
        ))}
      </View>

      {expenses.length > 0 && (
        <View style={{ gap: space[3] }}>
          <Heading level="h5">{t('byCategory', { kind: t('kinds.expense') })}</Heading>
          <Bars
            items={expenses.map((c) => ({
              key: c.category,
              label: t(`categories.${c.category}`),
              value: Number(c.total),
              display: amount(c.total),
            }))}
          />
        </View>
      )}

      <View style={{ gap: space[3] }}>
        <Heading level="h5">{t('donations')}</Heading>
        {summaryDonors(s).map((k) => (
          <Card key={k}>
            <Body size="body-sm" muted>
              {t(`counterparty.${FINANCE_DONOR_KEYS[k]}`)}
            </Body>
            <Heading level="h6">{amount(s.donations[k].total)}</Heading>
            <Body size="caption" muted>
              {t('donationsCount', { count: s.donations[k].count })}
            </Body>
          </Card>
        ))}
      </View>

      {latest && latest.length > 0 && (
        <View style={{ gap: space[3] }}>
          <Heading level="h5">{t('latest')}</Heading>
          {latest.map((e) => (
            <Card key={e.id}>
              <Body size="caption" muted>
                {formatDate(`${e.date}T12:00:00Z`, locale)} · {t(`kind.${e.kind}`)}
              </Body>
              <Body>{e.description}</Body>
              <Body size="body-sm" muted>
                {t('who')}: {who(e)}
              </Body>
              <Body strong>{amount(e.amount)}</Body>
              {e.status === 'voided' && (
                <Body size="body-sm" muted>
                  {t('voidedReason', { reason: e.voidReason ?? '' })}
                </Body>
              )}
            </Card>
          ))}
        </View>
      )}

      <Button
        label={t('pdf', { year: s.year })}
        variant="secondary"
        onPress={() =>
          void Linking.openURL(
            financeReportUrl(config.apiUrl, s.year, locale, FIRST_ORGANIZATION_SLUG),
          )
        }
      />
    </View>
  );
}
