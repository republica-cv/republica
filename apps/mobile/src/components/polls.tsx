import { formatDateTime, formatPercent } from '@republica/localization/format';
import type { Poll } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CloudOff, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { POLLS_KEY, usePollAnswers } from '@/lib/polls';
import { useSession } from '@/lib/session';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Button } from './button';
import { EmptyState, ErrorState, LoadingState } from './states';
import { Body, Heading } from './text';

type Phase = 'open' | 'closed';

/** Opções escolhidas (rádio na escolha única, caixas na múltipla, até ao máximo). */
function Choices({
  poll,
  selected,
  onChange,
}: {
  poll: Poll;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const { colors } = useTheme();
  const single = poll.maxChoices === 1;
  function toggle(id: string) {
    if (single) return onChange([id]);
    if (selected.includes(id)) return onChange(selected.filter((s) => s !== id));
    if (selected.length < poll.maxChoices) onChange([...selected, id]);
  }
  return (
    <View accessibilityRole={single ? 'radiogroup' : undefined} style={{ gap: space[2] }}>
      {poll.options.map((o) => {
        const checked = selected.includes(o.id);
        return (
          <Pressable
            key={o.id}
            accessibilityRole={single ? 'radio' : 'checkbox'}
            accessibilityState={{ checked }}
            accessibilityLabel={o.label}
            onPress={() => toggle(o.id)}
            style={{
              minHeight: touchMin,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[3],
              paddingHorizontal: space[3],
              borderRadius: radius.md,
              borderWidth: checked ? 2 : 1,
              borderColor: checked ? colors.accent : colors.border,
            }}
          >
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: single ? 10 : 4,
                borderWidth: 2,
                borderColor: checked ? colors.accent : colors['text-secondary'],
                backgroundColor: checked ? colors.accent : 'transparent',
              }}
            />
            <Body style={{ flex: 1 }}>{o.label}</Body>
          </Pressable>
        );
      })}
    </View>
  );
}

function Results({ poll }: { poll: Poll }) {
  const t = useTranslations('polls');
  const locale = useLocale();
  const { colors } = useTheme();
  const counts = new Map(poll.results?.options.map((o) => [o.optionId, o.count]));
  return (
    <View style={{ gap: space[2] }}>
      <Heading level="h6">{t('results')}</Heading>
      {poll.participants === 0 ? (
        <Body muted>{t('noParticipants')}</Body>
      ) : (
        poll.options.map((o) => {
          const count = counts.get(o.id) ?? 0;
          const ratio = count / poll.participants;
          return (
            <View key={o.id} style={{ gap: space[1] }}>
              <Body strong>{o.label}</Body>
              <Body size="body-sm" muted>
                {t('result', { count, percent: formatPercent(ratio, locale) })}
              </Body>
              {/* Repete o número do texto: decorativa para leitores de ecrã. */}
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{ height: 8, borderRadius: 4, backgroundColor: colors.border }}
              >
                <View
                  style={{
                    height: 8,
                    borderRadius: 4,
                    width: `${Math.round(Math.min(ratio, 1) * 100)}%`,
                    backgroundColor: colors.accent,
                  }}
                />
              </View>
            </View>
          );
        })
      )}
      {poll.maxChoices > 1 && (
        <Body size="caption" muted>
          {t('multipleNote', { count: poll.maxChoices })}
        </Body>
      )}
    </View>
  );
}

/** Uma sondagem: pergunta, estado e, conforme a situação, resposta, aviso ou resultados. */
export function PollCard({ poll }: { poll: Poll }) {
  const t = useTranslations('polls');
  const locale = useLocale();
  const router = useRouter();
  const { colors } = useTheme();
  const { status } = useSession();
  const answers = usePollAnswers();
  const [selected, setSelected] = useState<string[]>([]);
  const closesAt = formatDateTime(poll.closesAt, locale) ?? '';
  const open = poll.phase === 'open';
  const pending = answers.isPending(poll.id);
  const outcome = answers.outcome(poll.id);
  const answered = poll.me?.participated === true || outcome === 'sent';
  const refusal = outcome && outcome !== 'sent' ? outcome : null;

  /** O que a sondagem mostra a quem lê (resultados, aviso ou formulário). */
  function renderBody() {
    if (poll.results) {
      return <Results poll={poll} />;
    }
    if (!open) {
      return null;
    }
    if (pending) {
      return (
        <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'flex-start' }}>
          <CloudOff color={colors['text-secondary']} size={18} aria-hidden />
          <Body style={{ flex: 1 }}>{t('queued')}</Body>
        </View>
      );
    }
    if (status !== 'signedIn') {
      return (
        <Button label={t('signIn')} variant="secondary" onPress={() => router.push('/perfil')} />
      );
    }
    if (answered) {
      return (
        <Body>
          {t('answered')} {t('resultsLater', { date: closesAt })}
        </Body>
      );
    }
    if (poll.me && !poll.me.eligible) {
      return (
        <View style={{ gap: space[2] }}>
          <Body>{t('membersNote')}</Body>
          {config.webUrl && (
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => void Linking.openURL(`${config.webUrl}/participar/membro`)}
            >
              <Body style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}>
                {t('becomeMember')}
              </Body>
            </Pressable>
          )}
        </View>
      );
    }
    if (refusal !== 'closed') {
      return (
        <View style={{ gap: space[3] }}>
          <Body size="body-sm" muted>
            {poll.maxChoices === 1 ? t('chooseOne') : t('chooseUpTo', { count: poll.maxChoices })}
          </Body>
          <Choices poll={poll} selected={selected} onChange={setSelected} />
          <Button
            label={t('submit')}
            disabled={selected.length === 0}
            onPress={() => void answers.answer(poll.id, selected)}
          />
        </View>
      );
    }
    // Fechou antes de a resposta chegar: só o aviso (em cima).
    return null;
  }

  return (
    <View
      accessibilityLabel={poll.question}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[3],
      }}
    >
      {poll.audience === 'members' && (
        <View style={{ flexDirection: 'row', gap: space[1], alignItems: 'center' }}>
          <Lock color={colors['accent-secondary']} size={14} aria-hidden />
          <Body size="caption" style={{ color: colors['accent-secondary'] }}>
            {t('membersOnly')}
          </Body>
        </View>
      )}
      <Heading level="h5">{poll.question}</Heading>
      {poll.description && <Body muted>{poll.description}</Body>}
      <Body size="caption" muted>
        {open ? t('openUntil', { date: closesAt }) : t('closedOn', { date: closesAt })} ·{' '}
        {t('participants', { count: poll.participants })}
      </Body>
      {outcome === 'sent' && !poll.results && (
        <Body accessibilityLiveRegion="polite">{t('thanks')}</Body>
      )}
      {refusal && (
        <Body accessibilityRole="alert" style={{ color: colors.danger }}>
          {t(`errors.${refusal === 'rejected' ? 'unavailable' : refusal}`)}
        </Body>
      )}
      {renderBody()}
      <Body size="caption" muted>
        {t('indicative')}
      </Body>
    </View>
  );
}

/** Quantas respostas esperam pela rede (nunca esconder que se está offline). */
function QueueStatus() {
  const t = useTranslations('polls');
  const { status, retry } = usePollAnswers();
  if (status.pending === 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('pendingCount', { count: status.pending })}. ${t('retry')}`}
      onPress={() => void retry()}
      style={{ minHeight: touchMin, justifyContent: 'center' }}
    >
      <Body strong>{t('pendingCount', { count: status.pending })}</Body>
      <Body size="body-sm" muted>
        {t('retry')}
      </Body>
    </Pressable>
  );
}

/**
 * Sondagens na app (entrega 2.6c): abertas ou fechadas. Responder sem rede guarda a
 * resposta no dispositivo e envia-a quando a rede volta; se a sondagem fechou entretanto,
 * a resposta não conta e a pessoa é avisada.
 */
export function PollsScreen({ header: above }: { header?: React.ReactNode } = {}) {
  const t = useTranslations('polls');
  const api = useApi();
  const { status } = useSession();
  const { colors } = useTheme();
  const [phase, setPhase] = useState<Phase>('open');
  const query = useQuery({
    queryKey: [...POLLS_KEY, phase, status],
    queryFn: () => api.polls.list({ phase, limit: 50 }),
  });

  const tabs = (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space[2] }}>
      {(['open', 'closed'] as const).map((p) => {
        const active = p === phase;
        return (
          <Pressable
            key={p}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => setPhase(p)}
            style={{
              minHeight: touchMin,
              paddingHorizontal: space[4],
              justifyContent: 'center',
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: active ? colors.accent : colors.border,
              backgroundColor: active ? colors.accent : 'transparent',
            }}
          >
            <Body
              strong
              style={{ color: active ? colors['text-on-accent'] : colors['text-primary'] }}
            >
              {t(`phases.${p}`)}
            </Body>
          </Pressable>
        );
      })}
    </View>
  );

  const header = (
    <View style={{ gap: space[3], marginBottom: space[2] }}>
      {above}
      <Heading level="h4">{t('title')}</Heading>
      <Body muted>{t('intro')}</Body>
      <Body size="body-sm" muted>
        {t('privacy')}
      </Body>
      {tabs}
      <QueueStatus />
    </View>
  );

  if (query.isPending) {
    return (
      <View style={{ flex: 1, padding: space[4], gap: space[3] }}>
        {header}
        <LoadingState />
      </View>
    );
  }
  if (query.isError) {
    return (
      <View style={{ flex: 1, padding: space[4], gap: space[3] }}>
        {header}
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </View>
    );
  }
  return (
    <FlatList
      data={query.data.data}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PollCard poll={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={<EmptyState message={t(`empty.${phase}`)} />}
      ItemSeparatorComponent={() => <View style={{ height: space[3] }} />}
      contentContainerStyle={{ padding: space[4] }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    />
  );
}
