import { RefreshControl, ScrollView, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { IndicatorList } from '@/components/observatory';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Body } from '@/components/text';
import { useFlag } from '@/lib/flags';
import { useIndicators } from '@/lib/indicators';
import { space } from '@/theme';

/** Observatório (entrega 3.1d): indicadores por tema, também sem rede. Só com a flag. */
export default function ObservatoryScreen() {
  const t = useTranslations('observatory');
  const on = useFlag('observatory');
  const list = useIndicators();
  if (!on) return <EmptyState message={t('empty')} />;
  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4] }}
      refreshControl={
        <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />
      }
    >
      <Body muted>{t('intro')}</Body>
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState message={t('empty')} />
      ) : (
        <View>
          <IndicatorList indicators={list.data.data} offlineSince={list.data.offlineSince} />
        </View>
      )}
    </ScrollView>
  );
}
