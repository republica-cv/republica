import { slugSchema } from '@republica/validation';
import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView } from 'react-native';
import { useTranslations } from 'use-intl';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { CommunityView } from '@/components/territory';
import { isNotFound } from '@/lib/api';
import { useCommunity } from '@/lib/territory';
import { space } from '@/theme';

/**
 * Uma comunidade da diáspora (entrega 3.3d). Abre por deep link (`republica://diaspora/<slug>`
 * e `https://republica.cv/diaspora/<slug>`): o slug é validado.
 */
export default function CommunityScreen() {
  const t = useTranslations('territory.diaspora');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const valid = slugSchema.safeParse(slug);
  const query = useCommunity(valid.data ?? '');
  if (!valid.success || isNotFound(query.error)) return <EmptyState message={t('empty')} />;
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4] }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    >
      <CommunityView community={query.data.data} offlineSince={query.data.offlineSince} />
    </ScrollView>
  );
}
