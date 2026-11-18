import { useInfiniteQuery } from '@tanstack/react-query';
import { FlatList, RefreshControl, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { DemoBanner } from '@/components/demo-banner';
import { ProposalCard } from '@/components/proposal-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Body } from '@/components/text';
import { useApi } from '@/lib/api';
import { space } from '@/theme';

const PAGE = 20;

/** Todas as propostas públicas, por páginas (cursor da API), a carregar ao descer. */
export default function ProposalsScreen() {
  const t = useTranslations();
  const api = useApi();
  const locale = useLocale();
  const query = useInfiniteQuery({
    queryKey: ['proposals', 'list', locale],
    queryFn: ({ pageParam }) =>
      api.proposals.list({ limit: PAGE, ...(pageParam && { cursor: pageParam }) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  const items = query.data.pages.flatMap((page) => page.data);

  return (
    <FlatList
      data={items}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <ProposalCard proposal={item} />}
      ListHeaderComponent={
        <View style={{ gap: space[3], marginBottom: space[2] }}>
          <DemoBanner />
          <Body muted>{t('proposalsPage.intro')}</Body>
        </View>
      }
      ListEmptyComponent={<EmptyState />}
      ListFooterComponent={
        query.isFetchingNextPage ? (
          <Body muted style={{ textAlign: 'center', padding: space[4] }}>
            {t('mobile.loadMore')}
          </Body>
        ) : undefined
      }
      ItemSeparatorComponent={() => <View style={{ height: space[3] }} />}
      contentContainerStyle={{ padding: space[4] }}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
      }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    />
  );
}
