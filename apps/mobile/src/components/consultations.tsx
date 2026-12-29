import { formatDateTime, formatNumber, formatPercent } from '@republica/localization/format';
import type { Consultation, ConsultationAnswer, ConsultationQuestion } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ClipboardList, CloudOff, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { CONSULTATIONS_KEY, useConsultationAnswers } from '@/lib/consultations';
import { useSession } from '@/lib/session';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Button } from './button';
import { Field } from './field';
import { EmptyState, ErrorState, LoadingState } from './states';
import { Body, Heading } from './text';
import { sectionPath } from '@republica/deep-links';

type Phase = 'open' | 'closed';
type Draft = Record<string, { optionIds?: string[]; value?: number; text?: string }>;

const path = (id: string) => `/agora/consultas/${id}` as const;

function Card({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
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
      {children}
    </View>
  );
}

/** Âmbito e prazo: "Membros do concelho de Praia · Aberta até …". */
function Meta({ c }: { c: Consultation }) {
  const t = useTranslations('consultations');
  const locale = useLocale();
  const { colors } = useTheme();
  const date = formatDateTime(c.closesAt, locale) ?? '';
  return (
    <View style={{ gap: space[1] }}>
      {(c.scope !== 'national' || c.audience === 'members') && (
        <View style={{ flexDirection: 'row', gap: space[1], alignItems: 'center' }}>
          <MapPin color={colors['accent-secondary']} size={14} aria-hidden />
          <Body size="caption" style={{ color: colors['accent-secondary'] }}>
            {c.scope === 'national'
              ? t('membersOnly')
              : t(`scope.${c.scope}`, { name: c.territory?.name ?? '' })}
          </Body>
        </View>
      )}
      <Body size="caption" muted>
        {c.phase === 'open' ? t('openUntil', { date }) : t('closedOn', { date })} ·{' '}
        {t('participants', { count: c.participants })}
      </Body>
    </View>
  );
}

/** Uma consulta na lista: abre o questionário ou os resultados no ecrã da consulta. */
function ConsultationItem({ c }: { c: Consultation }) {
  const t = useTranslations('consultations');
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={c.title}
      onPress={() => router.push(path(c.id))}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card>
        <Heading level="h5">{c.title}</Heading>
        {c.proposal && (
          <Body size="body-sm" muted>
            {t('onProposal', { title: c.proposal.title })}
          </Body>
        )}
        <Meta c={c} />
        <Body strong style={{ color: colors['accent-secondary'] }}>
          {c.phase === 'open' && !c.me?.participated ? t('open') : t('details')}
        </Body>
      </Card>
    </Pressable>
  );
}

/** Quantas respostas esperam pela rede (nunca esconder que se está offline). */
function QueueStatus() {
  const t = useTranslations('consultations');
  const { status, retry } = useConsultationAnswers();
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

/** Consultas na Ágora (entrega 2.7c): abertas ou fechadas; cada uma abre no seu ecrã. */
export function ConsultationsScreen({ header }: { header?: React.ReactNode }) {
  const t = useTranslations('consultations');
  const tp = useTranslations('polls');
  const api = useApi();
  const { status } = useSession();
  const { colors } = useTheme();
  const [phase, setPhase] = useState<Phase>('open');
  const query = useQuery({
    queryKey: [...CONSULTATIONS_KEY, 'list', phase, status],
    queryFn: () => api.consultations.list({ phase, limit: 50 }),
  });

  const top = (
    <View style={{ gap: space[3], marginBottom: space[2] }}>
      {header}
      <Heading level="h4">{t('title')}</Heading>
      <Body muted>{t('intro')}</Body>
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
                {tp(`phases.${p}`)}
              </Body>
            </Pressable>
          );
        })}
      </View>
      <QueueStatus />
    </View>
  );

  if (query.isPending || query.isError) {
    return (
      <View style={{ flex: 1, padding: space[4], gap: space[3] }}>
        {top}
        {query.isPending ? (
          <LoadingState />
        ) : (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        )}
      </View>
    );
  }
  return (
    <FlatList
      data={query.data.data}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => <ConsultationItem c={item} />}
      ListHeaderComponent={top}
      ListEmptyComponent={<EmptyState message={t(`empty.${phase}`)} />}
      ItemSeparatorComponent={() => <View style={{ height: space[3] }} />}
      contentContainerStyle={{ padding: space[4] }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    />
  );
}

/** Escolhas de uma pergunta (rádio na única e na escala; caixas na múltipla, até ao máximo). */
function Choices({
  items,
  multiple,
  max,
  selected,
  onChange,
}: {
  items: { value: string; label: string; accessibilityLabel?: string }[];
  multiple: boolean;
  max: number;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const { colors } = useTheme();
  function toggle(value: string) {
    if (!multiple) return onChange([value]);
    if (selected.includes(value)) return onChange(selected.filter((s) => s !== value));
    if (selected.length < max) onChange([...selected, value]);
  }
  return (
    <View accessibilityRole={multiple ? undefined : 'radiogroup'} style={{ gap: space[2] }}>
      {items.map((item) => {
        const checked = selected.includes(item.value);
        return (
          <Pressable
            key={item.value}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityState={{ checked }}
            accessibilityLabel={item.accessibilityLabel ?? item.label}
            onPress={() => toggle(item.value)}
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
                borderRadius: multiple ? 4 : 10,
                borderWidth: 2,
                borderColor: checked ? colors.accent : colors['text-secondary'],
                backgroundColor: checked ? colors.accent : 'transparent',
              }}
            />
            <Body style={{ flex: 1 }}>{item.label}</Body>
          </Pressable>
        );
      })}
    </View>
  );
}

function QuestionInput({
  q,
  index,
  value,
  error,
  onChange,
}: {
  q: ConsultationQuestion;
  index: number;
  value: Draft[string] | undefined;
  error: string | undefined;
  onChange: (next: Draft[string]) => void;
}) {
  const t = useTranslations('consultations');
  const { colors } = useTheme();
  const title = `${index + 1}. ${q.prompt}${q.required ? '' : ` ${t('optional')}`}`;
  if (q.kind === 'text') {
    return (
      <Field
        label={title}
        hint={t('textHint')}
        error={error}
        multiline
        maxLength={1000}
        value={value?.text ?? ''}
        onChangeText={(text) => onChange({ text })}
        style={{ minHeight: 96, textAlignVertical: 'top' }}
      />
    );
  }
  const items =
    q.kind === 'scale'
      ? [1, 2, 3, 4, 5].map((v) => ({
          value: String(v),
          label:
            v === 1 && q.scaleMinLabel
              ? `1 (${q.scaleMinLabel})`
              : v === 5 && q.scaleMaxLabel
                ? `5 (${q.scaleMaxLabel})`
                : String(v),
          accessibilityLabel: t('scaleLabel', { value: v }),
        }))
      : q.options.map((o) => ({ value: o.id, label: o.label }));
  const selected =
    q.kind === 'scale'
      ? value?.value !== undefined
        ? [String(value.value)]
        : []
      : (value?.optionIds ?? []);
  const hint =
    q.kind === 'single_choice'
      ? t('chooseOne')
      : q.kind === 'multiple_choice'
        ? t('chooseUpTo', { count: q.maxChoices })
        : t('scaleHint');
  return (
    <View accessibilityLabel={q.prompt} style={{ gap: space[2] }}>
      <Heading level="h6">{title}</Heading>
      <Body size="body-sm" muted>
        {hint}
      </Body>
      {error && (
        <Body size="body-sm" accessibilityLiveRegion="polite" style={{ color: colors.danger }}>
          {error}
        </Body>
      )}
      <Choices
        items={items}
        multiple={q.kind === 'multiple_choice'}
        max={q.maxChoices}
        selected={selected}
        onChange={(next) =>
          onChange(q.kind === 'scale' ? { value: Number(next[0]) } : { optionIds: next })
        }
      />
    </View>
  );
}

/** Rascunho → respostas para a API (as opcionais vazias ficam de fora). */
function toAnswers(c: Consultation, draft: Draft): ConsultationAnswer['answers'] {
  return c.questions.flatMap((q): ConsultationAnswer['answers'] => {
    const d = draft[q.id];
    if (q.kind === 'text') {
      const text = d?.text?.trim();
      return text ? [{ questionId: q.id, text }] : [];
    }
    if (q.kind === 'scale') return d?.value ? [{ questionId: q.id, value: d.value }] : [];
    return d?.optionIds?.length ? [{ questionId: q.id, optionIds: d.optionIds }] : [];
  });
}

function Results({ c }: { c: Consultation }) {
  const t = useTranslations('consultations');
  const locale = useLocale();
  const { colors } = useTheme();
  const byQuestion = new Map(c.results?.map((r) => [r.questionId, r]));
  if (c.participants === 0) return <Body muted>{t('noParticipants')}</Body>;
  return (
    <View style={{ gap: space[4] }}>
      <Heading level="h5">{t('results')}</Heading>
      {c.questions.map((q, i) => {
        const r = byQuestion.get(q.id);
        const total = r?.answered ?? 0;
        const rows =
          q.kind === 'scale'
            ? (r?.scale ?? []).map((s) => ({
                key: String(s.value),
                label: String(s.value),
                count: s.count,
              }))
            : q.options.map((o) => ({
                key: o.id,
                label: o.label,
                count: r?.options.find((x) => x.optionId === o.id)?.count ?? 0,
              }));
        return (
          <View key={q.id} style={{ gap: space[2] }}>
            <Heading level="h6">
              {i + 1}. {q.prompt}
            </Heading>
            {q.kind === 'text' ? (
              <Body size="body-sm" muted>
                {t('comments', { count: total })}
              </Body>
            ) : (
              rows.map((row) => {
                const ratio = total > 0 ? row.count / total : 0;
                return (
                  <View key={row.key} style={{ gap: space[1] }}>
                    <Body strong>{row.label}</Body>
                    <Body size="body-sm" muted>
                      {t('result', { count: row.count, percent: formatPercent(ratio, locale) })}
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
            {q.kind === 'scale' && r?.average != null && (
              <Body size="body-sm">{t('average', { value: formatNumber(r.average, locale) })}</Body>
            )}
            {q.kind === 'multiple_choice' && (
              <Body size="caption" muted>
                {t('multipleNote', { count: q.maxChoices })}
              </Body>
            )}
          </View>
        );
      })}
    </View>
  );
}

/**
 * Uma consulta (entrega 2.7c): o questionário (validado no telemóvel antes de entrar na
 * fila), o aviso conforme a situação ou os resultados. Sem rede, as respostas ficam no
 * dispositivo e são enviadas quando a rede volta; se a consulta fechou entretanto, não
 * contam e a pessoa é avisada.
 */
export function ConsultationDetail({ c }: { c: Consultation }) {
  const t = useTranslations('consultations');
  const locale = useLocale();
  const router = useRouter();
  const { colors } = useTheme();
  const { status } = useSession();
  const answers = useConsultationAnswers();
  const [draft, setDraft] = useState<Draft>({});
  const [missing, setMissing] = useState<string[]>([]);
  const closesAt = formatDateTime(c.closesAt, locale) ?? '';
  const open = c.phase === 'open';
  const pending = answers.isPending(c.id);
  const outcome = answers.outcome(c.id);
  const answered = c.me?.participated === true || outcome === 'sent';
  const refusal = outcome && outcome !== 'sent' ? outcome : null;

  function submit() {
    const empty = c.questions
      .filter((q) => q.required && !toAnswers(c, { [q.id]: draft[q.id] ?? {} }).length)
      .map((q) => q.id);
    setMissing(empty);
    if (empty.length > 0) return;
    void answers.answer(c.id, toAnswers(c, draft));
  }

  function body() {
    if (c.results) return <Results c={c} />;
    if (!open) return null;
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
    if (c.me && !c.me.eligible) {
      return (
        <View style={{ gap: space[2] }}>
          <Body>{c.me.reason === 'out_of_scope' ? t('outOfScope') : t('membersNote')}</Body>
          {c.me.reason === 'members_only' && config.webUrl && (
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => void Linking.openURL(`${config.webUrl}${sectionPath('membership')}`)}
            >
              <Body style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}>
                {t('becomeMember')}
              </Body>
            </Pressable>
          )}
        </View>
      );
    }
    if (refusal === 'closed') return null;
    return (
      <View style={{ gap: space[6] }}>
        {c.questions.map((q, i) => (
          <QuestionInput
            key={q.id}
            q={q}
            index={i}
            value={draft[q.id]}
            error={missing.includes(q.id) ? t('errors.required') : undefined}
            onChange={(next) => setDraft({ ...draft, [q.id]: next })}
          />
        ))}
        {missing.length > 0 && (
          <Body accessibilityRole="alert" style={{ color: colors.danger }}>
            {t('requiredMissing')}
          </Body>
        )}
        <Button label={t('submit')} onPress={submit} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>
      <Heading level="h4">{c.title}</Heading>
      {c.proposal && <Body muted>{t('onProposal', { title: c.proposal.title })}</Body>}
      {c.description && <Body muted>{c.description}</Body>}
      <Meta c={c} />
      {outcome === 'sent' && !c.results && (
        <Body accessibilityLiveRegion="polite">{t('thanks')}</Body>
      )}
      {refusal && (
        <Body accessibilityRole="alert" style={{ color: colors.danger }}>
          {t(`errors.${refusal === 'rejected' ? 'unavailable' : refusal}`)}
        </Body>
      )}
      <Card>{body()}</Card>
      <Body size="caption" muted>
        {t('indicative')}
      </Body>
      <Body size="body-sm" muted>
        {t('privacy')}
      </Body>
    </ScrollView>
  );
}

/** Cartão no detalhe da proposta: a consulta aberta sobre ela (ou a última fechada). */
export function ConsultationOnProposal({ proposalId }: { proposalId: string }) {
  const t = useTranslations('consultations');
  const api = useApi();
  const locale = useLocale();
  const router = useRouter();
  const { colors } = useTheme();
  const query = useQuery({
    queryKey: [...CONSULTATIONS_KEY, 'proposal', proposalId],
    queryFn: async () => {
      const open = await api.consultations.list({ proposalId, phase: 'open', limit: 1 });
      if (open.data[0]) return open.data[0];
      return (
        (await api.consultations.list({ proposalId, phase: 'closed', limit: 1 })).data[0] ?? null
      );
    },
  });
  const c = query.data;
  if (!c) return null;
  const date = formatDateTime(c.closesAt, locale) ?? '';
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
        <ClipboardList color={colors['accent-secondary']} size={20} aria-hidden />
        <Heading level="h6">{t('onProposalCard.title')}</Heading>
      </View>
      <Body>
        {c.phase === 'open'
          ? t('onProposalCard.open', { date })
          : t('onProposalCard.closed', { date })}
      </Body>
      <Button
        label={c.phase === 'open' ? t('open') : t('seeResults')}
        variant={c.phase === 'open' ? 'primary' : 'secondary'}
        onPress={() => router.push(path(c.id))}
      />
      <Body size="caption" muted>
        {t('indicative')}
      </Body>
    </Card>
  );
}
