import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cookies } from 'next/headers';
import { AUTH_CLIENT_NAMESPACES, AuthCard, privateMetadata } from '@/components/auth/auth-card';
import { GoogleSignUpForm } from '@/components/auth/google-signup-form';
import { ClientMessages } from '@/i18n/client-messages';
import { redirect } from '@/i18n/navigation';
import { GOOGLE_SIGNUP_COOKIE, readJsonCookie, type GoogleSignup } from '@/lib/auth/google';

export async function generateMetadata({ params }: PageProps<'/[locale]/criar-conta/google'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.google' });
  return privateMetadata(t('signUpTitle'));
}

/**
 * Conta nova com Google (ADR-017): só depois do regresso da Google, com o bilhete curto da
 * API num cookie httpOnly. Sem ele (expirou ou acesso direto), volta-se ao login.
 */
export default async function GoogleSignUpPage({
  params,
}: PageProps<'/[locale]/criar-conta/google'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const signup = readJsonCookie<GoogleSignup>((await cookies()).get(GOOGLE_SIGNUP_COOKIE)?.value);
  if (!signup) redirect({ href: '/entrar?google=expirou', locale });
  const t = await getTranslations('auth.google');

  return (
    <AuthCard title={t('signUpTitle')} intro={t('signUpIntro')}>
      {signup && (
        <ClientMessages namespaces={AUTH_CLIENT_NAMESPACES}>
          <GoogleSignUpForm email={signup.email} displayName={signup.displayName} />
        </ClientMessages>
      )}
    </AuthCard>
  );
}
