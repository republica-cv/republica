import { ApiClientError } from '@republica/api-client';
import type { MatchReasons, Opportunity } from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { MapPin, Wifi } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { isNetworkError, useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { useSession } from '@/lib/session';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Button } from './button';
import { Field } from './field';
import { ShareButton } from './share';
import { EmptyState, ErrorState, LoadingState } from './states';
import { Body, Editorial, Heading } from './text';

/** Voluntariado na app (entrega 2.10c), dentro da tab Ágora. */
export const opportunityPath = (slug: string) => `/agora/voluntariado/${slug}` as const;
export const VOLUNTEERING_KEY = ['volunteering'] as const;

function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[2],
      }}
    >
      {children}
    </View>
  );
}

/** Onde: o concelho, "À distância" ou "Nacional". */
function usePlace() {
  const t = useTranslations('volunteering.place');
  return (o: Opportunity) =>
    [o.municipality?.name ?? (o.remote ? null : t('national')), o.remote && t('remote')]
      .filter(Boolean)
      .join(' · ');
}

/** Porque combina (só o que coincide com o meu perfil). */
function useReasons() {
  const t = useTranslations('volunteering');
  return (r: MatchReasons) =>
    [
      ...r.areas.map((a) => t(`areas.${a}`)),
      ...r.skills,
      ...r.availability.map((a) => t(`availability.${a}`)),
      ...(r.place ? [t(`place.${r.place}`)] : []),
    ].join(', ');
}

function OpportunityItem({ o, reasons }: { o: Opportunity; reasons?: MatchReasons }) {
  const t = useTranslations('volunteering');
  const router = useRouter();
  const place = usePlace();
  const why = useReasons();
  const { colors } = useTheme();
  const Icon = o.remote && !o.municipality ? Wifi : MapPin;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={o.title}
      onPress={() => router.push(opportunityPath(o.slug))}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card>
        <Heading level="h5">{o.title}</Heading>
        <Body size="caption" strong style={{ color: colors['accent-secondary'] }}>
          {o.areas.map((a) => t(`areas.${a}`)).join(' · ')}
        </Body>
        <View style={{ flexDirection: 'row', gap: space[1], alignItems: 'center' }}>
          <Icon color={colors['text-secondary']} size={14} aria-hidden />
          <Body size="caption" muted>
            {place(o)}
          </Body>
        </View>
        {reasons && <Body size="body-sm">{t('matches.why', { reasons: why(reasons) })}</Body>}
        {o.me?.status && (
          <Body size="caption" strong style={{ color: colors.success }}>
            {t(`applications.status.${o.me.status}`)}
          </Body>
        )}
      </Card>
    </Pressable>
  );
}

/**
 * Voluntariado na Ágora (entrega 2.10c): sugestões com o porquê, as minhas candidaturas e
 * as oportunidades abertas. O perfil regista-se no site (concelhos e países em listas longas).
 */
export function VolunteeringScreen({ header }: { header?: ReactNode }) {
  const t = useTranslations('volunteering');
  const api = useApi();
  const router = useRouter();
  const { status } = useSession();
  const signedIn = status === 'signedIn';
  const opportunities = useQuery({
    queryKey: [...VOLUNTEERING_KEY, 'open', status],
    queryFn: () => api.volunteering.list({ limit: 50 }),
  });
  const profile = useQuery({
    queryKey: ['me', 'volunteer'],
    queryFn: () => api.me.volunteer.get(),
    enabled: signedIn,
  });
  const matches = useQuery({
    queryKey: ['me', 'volunteer', 'matches'],
    queryFn: () => api.me.volunteer.matches(),
    enabled: signedIn && Boolean(profile.data?.profile),
  });
  const openWeb = () =>
    config.webUrl && void Linking.openURL(`${config.webUrl}/participar/voluntario#perfil`);
  const refresh = () => {
    void opportunities.refetch();
    if (signedIn) void profile.refetch();
    if (matches.isEnabled) void matches.refetch();
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}
    >
      {header}
      <Heading level="h4">{t('title')}</Heading>
      <Body muted>{t('intro')}</Body>
      <Body size="caption" muted>
        {t('privacy')}
      </Body>

      {!signedIn ? (
        <Card>
          <Body>{t('signInApp')}</Body>
          <Button label={t('signIn')} onPress={() => router.push('/perfil')} />
        </Card>
      ) : profile.isPending ? (
        <LoadingState />
      ) : profile.isError ? (
        <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
      ) : !profile.data.profile ? (
        <Card>
          <Body>{t('createOnWeb')}</Body>
          {config.webUrl && <Button label={t('profile.create')} onPress={openWeb} />}
        </Card>
      ) : (
        <View style={{ gap: space[3] }}>
          <Heading level="h5">{t('matches.title')}</Heading>
          {matches.isPending ? (
            <LoadingState />
          ) : matches.isError ? (
            <ErrorState error={matches.error} onRetry={() => void matches.refetch()} />
          ) : matches.data.data.length === 0 ? (
            <EmptyState message={t('matches.empty')} />
          ) : (
            matches.data.data.map((m) => (
              <OpportunityItem key={m.opportunity.id} o={m.opportunity} reasons={m.reasons} />
            ))
          )}
          {config.webUrl && <Button label={t('editOnWeb')} variant="secondary" onPress={openWeb} />}
        </View>
      )}

      <Heading level="h5">{t('opportunities.title')}</Heading>
      {opportunities.isPending ? (
        <LoadingState />
      ) : opportunities.isError ? (
        <ErrorState error={opportunities.error} onRetry={() => void opportunities.refetch()} />
      ) : opportunities.data.data.length === 0 ? (
        <EmptyState message={t('opportunities.empty')} />
      ) : (
        opportunities.data.data.map((o) => <OpportunityItem key={o.id} o={o} />)
      )}
    </ScrollView>
  );
}

/**
 * Uma oportunidade (2.10c): detalhes e candidatura com consentimento explícito (sem ele, o
 * botão não envia); depois, o estado e retirar a candidatura.
 */
export function OpportunityDetail({ opportunity: initial }: { opportunity: Opportunity }) {
  const t = useTranslations('volunteering');
  const api = useApi();
  const router = useRouter();
  const client = useQueryClient();
  const place = usePlace();
  const { colors } = useTheme();
  const [o, setO] = useState(initial);
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [missingConsent, setMissingConsent] = useState(false);
  const [done, setDone] = useState<'ok' | 'withdrawn' | null>(null);
  const application = useMutation({
    mutationFn: async (apply: boolean) => {
      if (apply) {
        await api.me.volunteer.apply({
          opportunityId: o.id,
          consent: true,
          ...(message.trim() && { message: message.trim() }),
        });
      } else {
        await api.me.volunteer.withdraw(o.id);
      }
      return apply;
    },
    onSuccess: (apply) => {
      setDone(apply ? 'ok' : 'withdrawn');
      setO((x) => ({ ...x, ...(x.me && { me: { status: apply ? 'pending' : null } }) }));
      void client.invalidateQueries({ queryKey: ['me', 'volunteer'] });
      void client.invalidateQueries({
        queryKey: VOLUNTEERING_KEY,
        predicate: (q) => q.queryKey[1] !== 'opportunity',
      });
    },
  });
  const failure = application.error;
  const failureText = isNetworkError(failure)
    ? t('offlineApply')
    : failure instanceof ApiClientError &&
        ['closed', 'already_applied'].includes(failure.details[0]?.issue ?? '')
      ? t(`errors.${failure.details[0]?.issue ?? 'unavailable'}`)
      : t('errors.unavailable');

  let action: ReactNode;
  if (o.me === null) {
    action = (
      <View style={{ gap: space[2] }}>
        <Body>{t('signInApp')}</Body>
        <Button label={t('signIn')} onPress={() => router.push('/perfil')} />
      </View>
    );
  } else if (o.me.status) {
    action = (
      <View style={{ gap: space[2] }}>
        <Body strong>{t('apply.status', { status: t(`applications.status.${o.me.status}`) })}</Body>
        <Button
          label={application.isPending ? t('apply.withdrawing') : t('apply.withdraw')}
          variant="secondary"
          disabled={application.isPending}
          onPress={() => application.mutate(false)}
        />
      </View>
    );
  } else if (o.status === 'closed') {
    action = <Body>{t('apply.closed')}</Body>;
  } else {
    action = (
      <View style={{ gap: space[3] }}>
        <Field
          label={t('apply.message')}
          hint={t('apply.messageHint')}
          value={message}
          onChangeText={setMessage}
          multiline
          maxLength={500}
          style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: space[2] }}
        />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          onPress={() => {
            setConsent(!consent);
            setMissingConsent(false);
          }}
          style={{ minHeight: touchMin, flexDirection: 'row', gap: space[2], alignItems: 'center' }}
        >
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 4,
              borderWidth: 2,
              borderColor: colors['accent-secondary'],
              backgroundColor: consent ? colors['accent-secondary'] : 'transparent',
            }}
          />
          <Body style={{ flex: 1 }}>{t('apply.consent')}</Body>
        </Pressable>
        {missingConsent && (
          <Body size="caption" accessibilityRole="alert" style={{ color: colors.danger }}>
            {t('errors.consent')}
          </Body>
        )}
        <Button
          label={application.isPending ? t('apply.pending') : t('apply.submit')}
          disabled={application.isPending}
          onPress={() => (consent ? application.mutate(true) : setMissingConsent(true))}
        />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
    >
      <Editorial>{o.title}</Editorial>
      <ShareButton target={{ kind: 'opportunity', slug: o.slug }} title={o.title} />
      <Body>{o.description}</Body>
      <Card>
        <Heading level="h5">{t('facts.title')}</Heading>
        <Body size="caption" muted>
          {t('facts.areas')}
        </Body>
        <Body>{o.areas.map((a) => t(`areas.${a}`)).join(', ')}</Body>
        <Body size="caption" muted>
          {t('facts.where')}
        </Body>
        <Body>{place(o)}</Body>
        {o.skills.length > 0 && (
          <>
            <Body size="caption" muted>
              {t('facts.skills')}
            </Body>
            <Body>{o.skills.join(', ')}</Body>
          </>
        )}
        {o.availability.length > 0 && (
          <>
            <Body size="caption" muted>
              {t('facts.availability')}
            </Body>
            <Body>{o.availability.map((a) => t(`availability.${a}`)).join(', ')}</Body>
          </>
        )}
      </Card>
      <Card>
        <Heading level="h5">{t('apply.title')}</Heading>
        {action}
        {done && (
          <Body size="body-sm" accessibilityLiveRegion="polite" style={{ color: colors.success }}>
            {done === 'ok' ? t('apply.done') : t('apply.withdrawn')}
          </Body>
        )}
        {application.isError && (
          <Body size="body-sm" accessibilityRole="alert" style={{ color: colors.danger }}>
            {failureText}
          </Body>
        )}
        <Body size="caption" muted>
          {t('privacy')}
        </Body>
      </Card>
    </ScrollView>
  );
}
