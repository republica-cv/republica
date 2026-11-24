import type { Me } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldCheck } from 'lucide-react-native';
import { Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { EnrollForm, SignInForm, VerifyForm } from '@/components/auth-forms';
import { Button } from '@/components/button';
import { ErrorState, LoadingState } from '@/components/states';
import { Body, Heading } from '@/components/text';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { useSession } from '@/lib/session';
import { MembershipCard } from '@/components/membership';
import { NotificationsCard } from '@/components/notifications';
import { SavedList } from '@/components/saved';
import { radius, space, useTheme } from '@/theme';

/** Perfil: entrar (com segundo fator) ou, com sessão, os dados da conta. */
export default function ProfileScreen() {
  const session = useSession();
  const tm = useTranslations('mobile');
  const ts = useTranslations('states');
  switch (session.status) {
    case 'loading':
      return <LoadingState />;
    case 'unavailable':
      return (
        <View style={{ padding: space[6] }}>
          <Body muted style={{ textAlign: 'center' }}>
            {tm('authUnavailable')}
          </Body>
        </View>
      );
    case 'signedOut':
      return <SignInForm />;
    case 'needsCode':
      return <VerifyForm />;
    case 'needsEnroll':
      return <EnrollForm />;
    case 'error':
      return (
        <View style={{ padding: space[6], gap: space[3] }}>
          <Body muted style={{ textAlign: 'center' }}>
            {ts('error')}
          </Body>
          <Button label={ts('retry')} variant="secondary" onPress={() => void session.refresh()} />
        </View>
      );
    case 'signedIn':
      return <Account />;
  }
}

function Account() {
  const api = useApi();
  const locale = useLocale();
  const session = useSession();
  const t = useTranslations('account');
  const me = useQuery({ queryKey: ['me', locale], queryFn: () => api.me.get() });

  if (me.isPending) return <LoadingState />;
  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4] }}
      refreshControl={
        <RefreshControl refreshing={me.isRefetching} onRefresh={() => void me.refetch()} />
      }
    >
      {me.isError ? (
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      ) : (
        <>
          <AccountDetails me={me.data} />
          <NotificationsCard />
          <MembershipCard />
          <SavedList />
        </>
      )}
      <Button label={t('signOut')} variant="secondary" onPress={() => void session.signOut()} />
    </ScrollView>
  );
}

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
        gap: space[2],
      }}
    >
      {children}
    </View>
  );
}

function AccountDetails({ me }: { me: Me }) {
  const t = useTranslations('account');
  const tm = useTranslations('mobile');
  const { colors } = useTheme();
  const mfaOn = me.mfa.aal === 'aal2';
  const Shield = mfaOn ? ShieldCheck : ShieldAlert;
  return (
    <>
      <Card>
        <Heading level="h4">{me.profile.displayName ?? t('noName')}</Heading>
        {me.profile.municipality && <Body muted>{me.profile.municipality.name}</Body>}
      </Card>

      {me.roles.length > 0 && (
        <Card>
          <Heading level="h6">{t('roles')}</Heading>
          {me.roles.map((r) => (
            <Body key={`${r.role}-${r.scopeRegion ?? ''}-${r.scopeMunicipality ?? ''}`}>
              {t(`role.${r.role}`)}
            </Body>
          ))}
        </Card>
      )}

      <Card>
        <Heading level="h6">{t('security.title')}</Heading>
        <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
          <Shield color={mfaOn ? colors.success : colors.warning} size={20} aria-hidden />
          <Body style={{ flex: 1 }}>{mfaOn ? t('security.mfaOn') : t('security.mfaOff')}</Body>
        </View>
        {me.mfa.required && !mfaOn && <Body muted>{t('security.mfaRequired')}</Body>}
        {config.webUrl && (
          <Pressable
            accessibilityRole="link"
            hitSlop={8}
            onPress={() => void Linking.openURL(`${config.webUrl}/perfil`)}
          >
            <Body style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}>
              {tm('manageOnWeb')}
            </Body>
          </Pressable>
        )}
      </Card>
    </>
  );
}
