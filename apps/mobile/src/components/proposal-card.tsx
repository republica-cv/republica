import { formatMoney } from '@republica/localization/format';
import type { ProposalSummary } from '@republica/validation';
import { Link } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { radius, space, useTheme } from '@/theme';
import { Body, Heading } from './text';

/** Setor traduzido (setores desconhecidos aparecem como "Outro"), como na web. */
export function useSectorLabel() {
  const t = useTranslations('proposals.sector');
  return (sector: string) => (t.has(sector) ? t(sector) : t('other'));
}

export function StatusBadge({ status }: { status: string }) {
  const t = useTranslations('proposals.status');
  const { colors } = useTheme();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: colors['bg-secondary'],
        borderRadius: radius.full,
        paddingHorizontal: space[3],
        paddingVertical: space[1],
      }}
    >
      <Body size="caption" strong>
        {t(status)}
      </Body>
    </View>
  );
}

/**
 * Proposta numa lista: título, estado, resumo, setor, concelho, custo e prazo (igual à
 * web). Toda a área do cartão abre a proposta; o leitor de ecrã anuncia uma ligação.
 */
export function ProposalCard({ proposal: p }: { proposal: ProposalSummary }) {
  const t = useTranslations('home.proposals');
  const te = useTranslations('endorsements');
  const locale = useLocale();
  const sector = useSectorLabel();
  const { colors } = useTheme();
  const cost = formatMoney(p.estimatedCost, p.currency, locale);
  const where = p.municipality?.name ?? t('national');
  return (
    <Link href={{ pathname: '/propostas/[slug]', params: { slug: p.slug } }} asChild>
      <Pressable
        accessibilityRole="link"
        style={({ pressed }) => ({
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.lg,
          padding: space[4],
          gap: space[2],
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <StatusBadge status={p.status} />
        <Heading level="h6">{p.title}</Heading>
        <Body size="body-sm" muted numberOfLines={2}>
          {p.summary}
        </Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4], rowGap: 4 }}>
          <Body size="caption" strong style={{ color: colors['category-1'] }}>
            {sector(p.sector)}
          </Body>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MapPin color={colors['text-secondary']} size={14} aria-hidden />
            <Body size="caption" muted>
              {where}
            </Body>
          </View>
          {cost && (
            <Body size="caption" muted>
              {t('cost', { cost })}
            </Body>
          )}
          {p.timelineMonths !== null && (
            <Body size="caption" muted>
              {t('deadline', { months: p.timelineMonths })}
            </Body>
          )}
          <Body size="caption" muted>
            {te('count', { count: p.supportCount })}
          </Body>
        </View>
      </Pressable>
    </Link>
  );
}
