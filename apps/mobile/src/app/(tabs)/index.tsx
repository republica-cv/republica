import { formatNumber } from '@republica/localization/format';
import type { PlatformStats } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale, useTranslations } from 'use-intl';
import { DemoBanner } from '@/components/demo-banner';
import { ProposalCard } from '@/components/proposal-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Body, Editorial, Heading } from '@/components/text';
import { useApi } from '@/lib/api';
import { useFlag } from '@/lib/flags';
import { radius, space, useTheme } from '@/theme';

/** Início: hero, propostas recentes e números reais da plataforma (como a web). */
export default function HomeScreen() {
  const t = useTranslations('home');
  const tData = useTranslations('observatory');
  const observatory = useFlag('observatory');
  const tFinance = useTranslations('transparency');
  const transparency = useFlag('transparency');
  const tTerritory = useTranslations('territory');
  const territory = useFlag('territory');
  const api = useApi();
  const locale = useLocale();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const proposals = useQuery({
    queryKey: ['proposals', 'latest', locale],
    queryFn: async () => (await api.proposals.list({ limit: 4 })).data,
  });
  const stats = useQuery({ queryKey: ['stats', locale], queryFn: () => api.stats() });

  const refreshing = proposals.isRefetching || stats.isRefetching;
  const refresh = () => void Promise.all([proposals.refetch(), stats.refetch()]);

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: space[8] }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View
        style={{
          backgroundColor: colors['sidebar-bg'],
          paddingTop: insets.top + space[8],
          paddingHorizontal: space[4],
          paddingBottom: space[8],
          gap: space[3],
        }}
      >
        <Editorial style={{ color: colors['sidebar-text'], fontSize: 36, lineHeight: 40 }}>
          {t('hero.title')}
        </Editorial>
        <Body size="body-lg" style={{ color: colors['sidebar-text'] }}>
          {t('hero.subtitle')}
        </Body>
      </View>
      <DemoBanner />

      <View style={{ padding: space[4], gap: space[4] }}>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Heading level="h4">{t('proposals.title')}</Heading>
          <Link href="/propostas" asChild>
            <Pressable accessibilityRole="link" hitSlop={12}>
              <Body strong style={{ color: colors['accent-secondary'] }}>
                {t('proposals.seeAll')}
              </Body>
            </Pressable>
          </Link>
        </View>
        {proposals.isPending ? (
          <LoadingState />
        ) : proposals.isError ? (
          <ErrorState error={proposals.error} onRetry={() => void proposals.refetch()} />
        ) : proposals.data.length === 0 ? (
          <EmptyState />
        ) : (
          proposals.data.map((p) => <ProposalCard key={p.id} proposal={p} />)
        )}

        {observatory && (
          <Link href="/dados" asChild>
            <Pressable
              accessibilityRole="link"
              style={({ pressed }) => ({
                opacity: pressed ? 0.85 : 1,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: radius.lg,
                padding: space[4],
                gap: space[2],
              })}
            >
              <Heading level="h5">{tData('title')}</Heading>
              <Body muted>{tData('intro')}</Body>
              <Body strong style={{ color: colors['accent-secondary'] }}>
                {tData('homeLink')}
              </Body>
            </Pressable>
          </Link>
        )}
        {transparency && (
          <Link href="/transparencia" asChild>
            <Pressable
              accessibilityRole="link"
              style={({ pressed }) => ({
                opacity: pressed ? 0.85 : 1,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: radius.lg,
                padding: space[4],
                gap: space[2],
              })}
            >
              <Heading level="h5">{tFinance('title')}</Heading>
              <Body muted>{tFinance('intro')}</Body>
              <Body strong style={{ color: colors['accent-secondary'] }}>
                {tFinance('open')}
              </Body>
            </Pressable>
          </Link>
        )}

        {territory && (
          <Link href="/territorio" asChild>
            <Pressable
              accessibilityRole="link"
              style={({ pressed }) => ({
                opacity: pressed ? 0.85 : 1,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: radius.lg,
                padding: space[4],
                gap: space[2],
              })}
            >
              <Heading level="h5">{tTerritory('title')}</Heading>
              <Body muted>{tTerritory('intro')}</Body>
              <Body strong style={{ color: colors['accent-secondary'] }}>
                {tTerritory('open')}
              </Body>
            </Pressable>
          </Link>
        )}

        {/* Números reais: se a API falhar, a secção não aparece (nunca números inventados). */}
        {stats.data && <Stats stats={stats.data} />}
      </View>
    </ScrollView>
  );
}

function Stats({ stats }: { stats: PlatformStats }) {
  const t = useTranslations('home.stats');
  const locale = useLocale();
  const { colors } = useTheme();
  const items = [
    { value: stats.proposals, label: t('proposals', { count: stats.proposals }) },
    { value: stats.documents, label: t('documents', { count: stats.documents }) },
    { value: stats.news, label: t('news', { count: stats.news }) },
    { value: stats.municipalities, label: t('municipalities') },
  ];
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderColor: colors.border,
        borderWidth: 1,
        padding: space[4],
        gap: space[3],
      }}
    >
      <Heading level="h6">{t('title')}</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space[3] }}>
        {items.map(({ value, label }) => (
          // Lê-se "8 propostas públicas": número e rótulo juntos.
          <View key={label} accessible style={{ width: '50%' }}>
            <Heading level="h5">{formatNumber(value, locale)}</Heading>
            <Body size="caption" muted>
              {label}
            </Body>
          </View>
        ))}
      </View>
    </View>
  );
}
