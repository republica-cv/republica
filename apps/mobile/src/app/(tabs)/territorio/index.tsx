import { useRouter } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/button';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import {
  activeMunicipalities,
  Card,
  DIASPORA_PATH,
  IslandList,
  IslandsMap,
  OfflineNote,
} from '@/components/territory';
import { Body, Heading } from '@/components/text';
import { useFlag } from '@/lib/flags';
import { useTerritory } from '@/lib/territory';
import { space } from '@/theme';

/**
 * Território (entrega 3.3d): o mapa das ilhas, a lista de ilhas com os núcleos (a
 * navegação acessível) e a diáspora. Também sem rede. Só com a flag `territory`.
 */
export default function TerritoryScreen() {
  const t = useTranslations('territory');
  const on = useFlag('territory');
  const router = useRouter();
  const query = useTerritory();
  if (!on) return <EmptyState message={t('error')} />;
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
      ) : (
        <>
          <OfflineNote since={query.data.offlineSince} />
          <Card>
            <Heading level="h5">{t('map')}</Heading>
            <IslandsMap
              active={activeMunicipalities(query.data.data.summary)}
              names={Object.fromEntries(
                query.data.data.summary.regions.map((r) => [r.slug, r.name]),
              )}
            />
          </Card>
          <View style={{ gap: space[2] }}>
            <Heading level="h5">{t('islands')}</Heading>
            <IslandList summary={query.data.data.summary} />
          </View>
          <Card>
            <Heading level="h5">{t('diaspora.title')}</Heading>
            <Body muted>{t('diaspora.intro')}</Body>
            <Body size="body-sm" muted>
              {t('diaspora.count', {
                count: query.data.data.summary.diaspora.communities,
                countries: query.data.data.summary.diaspora.countries.length,
              })}
            </Body>
            <Button
              label={t('diaspora.see')}
              variant="secondary"
              onPress={() => router.push(DIASPORA_PATH)}
            />
          </Card>
        </>
      )}
    </ScrollView>
  );
}
