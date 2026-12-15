import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AUTH_CLIENT_NAMESPACES, AuthCard, privateMetadata } from '@/components/auth/auth-card';
import { GoogleButton } from '@/components/auth/google-button';
import { RegisterForm } from '@/components/auth/register-form';
import { ClientMessages } from '@/i18n/client-messages';
import { Link, redirect } from '@/i18n/navigation';
import { getMe } from '@/lib/auth/server';
import { config } from '@/lib/config';

export async function generateMetadata({ params }: PageProps<'/[locale]/criar-conta'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.register' });
  return privateMetadata(t('title'));
}

/** Registo público (ADR-016). A password escolhe-se depois de confirmar o email. */
export default async function RegisterPage({ params }: PageProps<'/[locale]/criar-conta'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Já com sessão: não há conta a criar.
  if (await getMe(locale)) redirect({ href: '/perfil', locale });
  const t = await getTranslations('auth.register');

  return (
    <AuthCard
      title={t('title')}
      intro={t('intro')}
      footer={
        <p className="text-body-sm text-fg-muted">
          {t('haveAccount')}{' '}
          <Link
            href="/entrar"
            className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2"
          >
            {t('signIn')}
          </Link>
        </p>
      }
    >
      <GoogleButton next="/perfil" />
      <ClientMessages namespaces={AUTH_CLIENT_NAMESPACES}>
        <RegisterForm apiUrl={config.publicApiUrl} siteKey={config.turnstileSiteKey} />
      </ClientMessages>
    </AuthCard>
  );
}
