import { AUTH_CLIENT_NAMESPACES } from '@/components/auth/auth-card';
import { ClientMessages } from '@/i18n/client-messages';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthCard, privateMetadata } from '@/components/auth/auth-card';
import { NewPasswordForm } from '@/components/auth/forms';
import { redirect } from '@/i18n/navigation';
import { verifyPath } from '@/lib/auth/paths';
import { getAuth } from '@/lib/auth/server';

export async function generateMetadata({ params }: PageProps<'/[locale]/conta/nova-password'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.newPassword' });
  return privateMetadata(t('title'));
}

/** Aberta pela ligação de recuperação (que cria a sessão) ou por quem já entrou. */
export default async function NewPasswordPage({
  params,
}: PageProps<'/[locale]/conta/nova-password'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const status = await (await getAuth()).mfaStatus();
  if (!status.ok) redirect({ href: '/entrar?link=invalido', locale });
  // Conta com segundo fator: verificar o código antes de mudar a password.
  else if (status.data.current === 'aal1' && status.data.next === 'aal2') {
    redirect({ href: verifyPath('/conta/nova-password'), locale });
  }
  const t = await getTranslations('auth.newPassword');
  return (
    <AuthCard title={t('title')} intro={t('intro')}>
      <ClientMessages namespaces={AUTH_CLIENT_NAMESPACES}>
        <NewPasswordForm />
      </ClientMessages>
    </AuthCard>
  );
}
