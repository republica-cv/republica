import { slugSchema } from '@republica/validation';
import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView } from 'react-native';
import { useTranslations } from 'use-intl';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { ChapterView } from '@/components/territory';
import { isNotFound } from '@/lib/api';
import { useChapter } from '@/lib/territory';
import { space } from '@/theme';

/**
 * Um núcleo local (entrega 3.3d). Abre por deep link (`republica://territorio/nucleos/<slug>`
 * e `https://republica.cv/territorio/nucleos/<slug>`): o slug é validado.
 */
export default function ChapterScreen() {
  const t = useTranslations('territory');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const valid = slugSchema.safeParse(slug);
  const query = useChapter(valid.data ?? '');
  if (!valid.success || isNotFound(query.error)) return <EmptyState message={t('noChapters')} />;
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
      <ChapterView chapter={query.data.data} offlineSince={query.data.offlineSince} />
    </ScrollView>
  );
}
