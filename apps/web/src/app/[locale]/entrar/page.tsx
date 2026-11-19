import { AUTH_CLIENT_NAMESPACES } from '@/components/auth/auth-card';
import { ClientMessages } from '@/i18n/client-messages';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthCard, privateMetadata } from '@/components/auth/auth-card';
import { FormMessage } from '@/components/auth/fields';
import { SignInForm } from '@/components/auth/forms';
import { Link, redirect } from '@/i18n/navigation';
import { safeNext } from '@/lib/auth/paths';
import { getMe } from '@/lib/auth/server';
import { searchParam } from '@/lib/seo';

export async function generateMetadata({ params }: PageProps<'/[locale]/entrar'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.signIn' });
  return privateMetadata(t('title'));
}

export default async function SignInPage({ params, searchParams }: PageProps<'/[locale]/entrar'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;
  const next = safeNext(searchParam(query, 'next'));
  // Já com sessão: segue para o destino.
  if (await getMe(locale)) redirect({ href: next, locale });
  const t = await getTranslations('auth.signIn');

  return (
    <AuthCard
      title={t('title')}
      intro={t('intro')}
      footer={
        <>
          <Link
            href="/recuperar-password"
            className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2"
          >
            {t('forgot')}
          </Link>
          <p className="text-body-sm text-fg-muted">
            {t('noAccount')}{' '}
            <Link
              href="/criar-conta"
              className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2"
            >
              {t('createAccount')}
            </Link>
          </p>
        </>
      }
    >
      {searchParam(query, 'criada') && (
        <FormMessage tone="success">{t('accountCreated')}</FormMessage>
      )}
      {searchParam(query, 'alterada') && (
        <FormMessage tone="success">{t('passwordChanged')}</FormMessage>
      )}
      {searchParam(query, 'link') && <FormMessage tone="error">{t('linkInvalid')}</FormMessage>}
      <ClientMessages namespaces={AUTH_CLIENT_NAMESPACES}>
        <SignInForm next={next} />
      </ClientMessages>
    </AuthCard>
  );
}
