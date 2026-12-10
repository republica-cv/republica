import { RefreshControl, ScrollView } from 'react-native';
import { useTranslations } from 'use-intl';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { CommunitiesByCountry, OfflineNote } from '@/components/territory';
import { Body } from '@/components/text';
import { useFlag } from '@/lib/flags';
import { useTerritory } from '@/lib/territory';
import { space } from '@/theme';

/** Diáspora (entrega 3.3d): as comunidades por país. Também sem rede. */
export default function DiasporaScreen() {
  const t = useTranslations('territory.diaspora');
  const on = useFlag('territory');
  const query = useTerritory();
  if (!on) return <EmptyState message={t('empty')} />;
  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[6] }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    >
      <Body muted>{t('intro')}</Body>
      <Body size="body-sm" muted>
        {t('privacy')}
      </Body>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.data.communities.length === 0 ? (
        <EmptyState message={t('empty')} />
      ) : (
        <>
          <OfflineNote since={query.data.offlineSince} />
          <CommunitiesByCountry communities={query.data.data.communities} />
        </>
      )}
    </ScrollView>
  );
}
