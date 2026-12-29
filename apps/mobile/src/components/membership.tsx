import { formatDate } from '@republica/localization/format';
import { ONBOARDING_STEPS, type Membership, type OnboardingStep } from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react-native';
import { Linking, Pressable, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { radius, space, useTheme } from '@/theme';
import { Button } from './button';
import { ErrorState } from './states';
import { Body, Heading } from './text';
import { sectionPath } from '@republica/deep-links';

/** Na chave "me": sair da sessão apaga-a com o resto dos dados da conta. */
const KEY = ['me', 'membership'] as const;

function WebLink({ label, path }: { label: string; path: string }) {
  const { colors } = useTheme();
  if (!config.webUrl) return null;
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={8}
      onPress={() => void Linking.openURL(`${config.webUrl}${path}`)}
    >
      <Body style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}>
        {label}
      </Body>
    </Pressable>
  );
}

/** Acolhimento: os passos ficam na API, por isso o que se fez na web aparece aqui. */
function Onboarding({ done }: { done: readonly OnboardingStep[] }) {
  const t = useTranslations('membership.onboarding');
  const api = useApi();
  const client = useQueryClient();
  const { colors } = useTheme();
  const complete = useMutation({
    mutationFn: (step: OnboardingStep) => api.me.membership.completeStep(step),
    onSuccess: (membership: Membership) => client.setQueryData(KEY, { membership }),
  });
  return (
    <View style={{ gap: space[3], marginTop: space[2] }}>
      <Heading level="h6">{t('title')}</Heading>
      <Body muted>{t('progress', { done: done.length, total: ONBOARDING_STEPS.length })}</Body>
      {ONBOARDING_STEPS.map((step) => {
        const isDone = done.includes(step);
        return (
          <View
            key={step}
            style={{
              gap: space[2],
              padding: space[3],
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: radius.md,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Body style={{ flex: 1, fontWeight: '600' }}>{t(`${step}.title`)}</Body>
              {isDone && (
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
                  accessible
                  accessibilityLabel={t('done')}
                >
                  <Check color={colors.success} size={16} aria-hidden />
                  <Body style={{ color: colors.success }}>{t('done')}</Body>
                </View>
              )}
            </View>
            <Body>{t(`${step}.body`)}</Body>
            {!isDone && (
              <Button
                label={t('markDone')}
                variant="secondary"
                disabled={complete.isPending}
                onPress={() => complete.mutate(step)}
              />
            )}
          </View>
        );
      })}
      {complete.isError && <ErrorState error={complete.error} />}
    </View>
  );
}

/**
 * Adesão no perfil (entrega 2.2c): o estado e o acolhimento. Pedir, cancelar e ler os
 * princípios fazem-se na web (abre o navegador), como o registo.
 */
export function MembershipCard() {
  const t = useTranslations('membership');
  const api = useApi();
  const locale = useLocale();
  const { colors } = useTheme();
  const query = useQuery({ queryKey: KEY, queryFn: () => api.me.membership.get() });

  const body = () => {
    if (query.isPending) return <Body muted>{t('profileCard.loading')}</Body>;
    if (query.isError)
      return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
    const m = query.data.membership;
    const date = (iso: string | null) => formatDate(iso, locale) ?? '';
    if (!m || m.status === 'cancelled') {
      return (
        <>
          <Body>{m ? t('status.cancelled') : t('profileCard.none')}</Body>
          <WebLink label={t('profileCard.join')} path={sectionPath('membership')} />
        </>
      );
    }
    if (m.status === 'rejected') {
      return (
        <>
          <Body>{t('status.rejected', { date: date(m.requestedAt) })}</Body>
          {m.decisionNote && (
            <Body muted>{t('status.rejectedNote', { note: m.decisionNote })}</Body>
          )}
          <WebLink label={t('profileCard.join')} path={sectionPath('membership')} />
        </>
      );
    }
    if (m.status === 'pending') {
      return (
        <>
          <Body>{t('status.pending', { date: date(m.requestedAt) })}</Body>
          <WebLink label={t('profileCard.open')} path={sectionPath('membership')} />
        </>
      );
    }
    return (
      <>
        <Body>{t('status.approved', { date: date(m.decidedAt) })}</Body>
        <Onboarding done={m.onboarding} />
        <WebLink label={t('profileCard.open')} path={sectionPath('membership')} />
      </>
    );
  };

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
      <Heading level="h6">{t('profileCard.title')}</Heading>
      {body()}
    </View>
  );
}
