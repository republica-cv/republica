import { RefreshControl, ScrollView } from 'react-native';
import { useTranslations } from 'use-intl';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Body } from '@/components/text';
import { TransparencySummary } from '@/components/transparency';
import { useFinanceSummary, useLatestEntries } from '@/lib/finance';
import { useFlag } from '@/lib/flags';
import { space } from '@/theme';

/** Transparência (entrega 3.2d): o resumo do ano, também sem rede. Só com a flag. */
export default function TransparencyScreen() {
  const t = useTranslations('transparency');
  const on = useFlag('transparency');
  const summary = useFinanceSummary();
  const latest = useLatestEntries(summary.data?.data.year);
  if (!on) return <EmptyState message={t('empty')} />;
  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4] }}
      refreshControl={
        <RefreshControl
          refreshing={summary.isRefetching}
          onRefresh={() => void Promise.all([summary.refetch(), latest.refetch()])}
        />
      }
    >
      <Body muted>{t('intro')}</Body>
      <Body size="body-sm" muted>
        {t('privacy')}
      </Body>
      {summary.isPending ? (
        <LoadingState />
      ) : summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : summary.data.data.years.length === 0 ? (
        <EmptyState message={t('empty')} />
      ) : (
        <TransparencySummary
          summary={summary.data.data}
          offlineSince={summary.data.offlineSince}
          latest={latest.data}
        />
      )}
    </ScrollView>
  );
}
