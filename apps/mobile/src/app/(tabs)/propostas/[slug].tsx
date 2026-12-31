import { formatDate, formatMoney, formatNumber } from '@republica/localization/format';
import { slugSchema, type ProposalDetail } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { useSectorLabel, StatusBadge } from '@/components/proposal-card';
import { CommentsSection } from '@/components/comments';
import { ConsultationOnProposal } from '@/components/consultations';
import { EndorseButton } from '@/components/endorse';
import { SaveButton } from '@/components/saved';
import { ShareButton } from '@/components/share';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Body, Editorial, Heading } from '@/components/text';
import { isNotFound, useApi } from '@/lib/api';
import { useFlag } from '@/lib/flags';
import { radius, space, useTheme } from '@/theme';

/**
 * Detalhe de uma proposta. Também abre por deep link (`republica://propostas/<slug>`):
 * o parâmetro é validado antes de qualquer pedido (docs/mobile.md).
 */
export default function ProposalScreen() {
  const t = useTranslations('mobile');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const locale = useLocale();
  const query = useQuery({
    queryKey: ['proposals', 'detail', slug, locale],
    queryFn: () => api.proposals.get(valid.data ?? ''),
    enabled: valid.success,
  });

  if (!valid.success || isNotFound(query.error)) {
    return <EmptyState message={t('proposalNotFound')} />;
  }
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <ProposalBody proposal={query.data} />;
}

/** Só ligações web abrem no navegador (nunca outros esquemas: tel:, intent:, apps…). */
const webUrl = (url: string | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);

/** Texto longo em parágrafos (as linhas em branco separam parágrafos, como na web). */
function Paragraphs({ text }: { text: string }) {
  return text
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((p, i) => <Body key={i}>{p.trim()}</Body>);
}

function ProposalBody({ proposal: p }: { proposal: ProposalDetail }) {
  const t = useTranslations('proposalsPage');
  const tHome = useTranslations('home.proposals');
  const locale = useLocale();
  const sector = useSectorLabel();
  const { colors } = useTheme();
  // Consulta sobre a proposta (2.7c): só com a flag.
  const consultations = useFlag('consultations');
  const notDefined = t('facts.notDefined');
  const sections = (['problem', 'diagnosis', 'objective', 'solution', 'beneficiaries'] as const)
    .map((key) => ({ key, text: p[key] }))
    .filter((s) => s.text.trim());

  const facts = [
    {
      label: t('facts.cost'),
      value: formatMoney(p.estimatedCost, p.currency, locale) ?? notDefined,
    },
    { label: t('facts.funding'), value: p.fundingSource ?? notDefined },
    {
      label: t('facts.timeline'),
      value: p.timelineMonths === null ? notDefined : t('months', { months: p.timelineMonths }),
    },
    { label: t('facts.scope'), value: p.municipality?.name ?? tHome('national') },
    { label: t('facts.priority'), value: t(`priority.${p.priority}`) },
  ];

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
    >
      <Stack.Screen options={{ title: sector(p.sector) }} />
      <StatusBadge status={p.status} />
      <EndorseButton proposalId={p.id} initialCount={p.supportCount} />
      <SaveButton item={{ targetType: 'proposal', targetId: p.id, title: p.title, slug: p.slug }} />
      <ShareButton
        target={{ kind: 'proposal', slug: p.slug, organization: p.organization.slug }}
        title={p.title}
      />
      <Editorial>{p.title}</Editorial>
      <Body size="body-lg" muted>
        {p.summary}
      </Body>

      {sections.map((s) => (
        <View key={s.key} style={{ gap: space[2] }}>
          <Heading level="h5">{t(`sections.${s.key}`)}</Heading>
          <Paragraphs text={s.text} />
        </View>
      ))}

      <View
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.lg,
          padding: space[4],
          gap: space[3],
        }}
      >
        <Heading level="h5">{t('facts.title')}</Heading>
        {facts.map((f) => (
          <View key={f.label} accessible>
            <Body size="caption" muted>
              {f.label}
            </Body>
            <Body>{f.value}</Body>
          </View>
        ))}

        {p.indicators.length > 0 && (
          <View style={{ gap: space[1] }}>
            <Body size="caption" muted>
              {t('facts.indicators')}
            </Body>
            {p.indicators.map((i) => (
              <Body key={i.name}>
                {'• '}
                {i.name}
                {i.target !== undefined &&
                  `: ${formatNumber(i.target, locale)}${i.unit ? ` ${i.unit}` : ''}`}
              </Body>
            ))}
          </View>
        )}

        <View style={{ gap: space[1] }}>
          <Body size="caption" muted>
            {t('facts.sources')}
          </Body>
          {p.sources.length === 0 ? (
            <Body>{t('facts.noSources')}</Body>
          ) : (
            p.sources.map((s) => {
              const url = webUrl(s.url);
              return url ? (
                <Pressable
                  key={s.title}
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL(url)}
                >
                  <Body
                    style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}
                  >
                    {s.title}
                  </Body>
                </Pressable>
              ) : (
                <Body key={s.title}>{s.title}</Body>
              );
            })
          )}
        </View>

        <Body size="caption" muted>
          {t('facts.version', { version: p.version })} ·{' '}
          {t('facts.updated', { date: formatDate(p.updatedAt, locale) ?? '' })}
        </Body>
      </View>

      {consultations && <ConsultationOnProposal proposalId={p.id} />}
      <CommentsSection slug={p.slug} proposalId={p.id} />
    </ScrollView>
  );
}
