import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AUTH_CLIENT_NAMESPACES, AuthCard, privateMetadata } from '@/components/auth/auth-card';
import { FormMessage } from '@/components/auth/fields';
import { RecoverLinkForm } from '@/components/auth/forms';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { searchParam } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/recuperar-password/continuar'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.recoverLink' });
  return privateMetadata(t('title'));
}

/**
 * Ligação do email de recuperação (o email sai da nossa API). Abrir a página não gasta
 * nada: só o botão (os antivírus de email que abrem ligações não gastam o token).
 */
export default async function RecoverLinkPage({
  params,
  searchParams,
}: PageProps<'/[locale]/recuperar-password/continuar'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const token = searchParam(await searchParams, 'token') ?? '';
  const t = await getTranslations('auth.recoverLink');

  return (
    <AuthCard
      title={t('title')}
      intro={t('intro')}
      footer={
        <Link
          href="/recuperar-password"
          className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2"
        >
          {t('again')}
        </Link>
      }
    >
      {token ? (
        <ClientMessages namespaces={AUTH_CLIENT_NAMESPACES}>
          <RecoverLinkForm token={token} />
        </ClientMessages>
      ) : (
        <FormMessage tone="error">{t('invalid')}</FormMessage>
      )}
    </AuthCard>
  );
}
