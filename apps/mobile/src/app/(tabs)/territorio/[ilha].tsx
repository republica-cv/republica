import { slugSchema } from '@republica/validation';
import { Stack, useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import {
  activeMunicipalities,
  Card,
  ChapterList,
  IslandsMap,
  OfflineNote,
} from '@/components/territory';
import { Body, Heading } from '@/components/text';
import { useTerritory } from '@/lib/territory';
import { space } from '@/theme';

/** Uma ilha (entrega 3.3d): o mapa dos concelhos e os núcleos de cada um. Também sem rede. */
export default function IslandScreen() {
  const t = useTranslations('territory');
  const { ilha } = useLocalSearchParams<{ ilha: string }>();
  const valid = slugSchema.safeParse(ilha);
  const query = useTerritory();
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  const { summary, chapters } = query.data.data;
  const region = valid.success ? summary.regions.find((r) => r.slug === valid.data) : undefined;
  if (!region) return <EmptyState message={t('noChapters')} />;
  const names = Object.fromEntries(region.municipalities.map((m) => [m.slug, m.name]));
  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[6] }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    >
      <Stack.Screen options={{ title: region.name }} />
      <Body muted>{t('islandIntro', { island: region.name })}</Body>
      <OfflineNote since={query.data.offlineSince} />
      <Card>
        <IslandsMap island={region.slug} active={activeMunicipalities(summary)} names={names} />
      </Card>
      <View style={{ gap: space[6] }}>
        <Heading level="h5">{t('municipalities')}</Heading>
        {region.municipalities.map((m) => {
          const here = chapters.filter((c) => c.municipality.slug === m.slug);
          return (
            <View key={m.slug} style={{ gap: space[2] }}>
              <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}
              >
                <Heading level="h6" style={{ flex: 1 }}>
                  {m.name}
                </Heading>
                <Body size="body-sm" muted>
                  {t('chaptersCount', { count: here.length })}
                </Body>
              </View>
              {here.length > 0 && <ChapterList chapters={here} />}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}
