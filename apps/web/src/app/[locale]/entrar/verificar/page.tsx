import { AUTH_CLIENT_NAMESPACES } from '@/components/auth/auth-card';
import { ClientMessages } from '@/i18n/client-messages';
import { buttonVariants } from '@republica/ui';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthCard, privateMetadata } from '@/components/auth/auth-card';
import { VerifyForm } from '@/components/auth/forms';
import { redirect } from '@/i18n/navigation';
import { signOutAction } from '@/lib/auth/actions';
import { safeNext, signInPath } from '@/lib/auth/paths';
import { getAuth } from '@/lib/auth/server';
import { searchParam } from '@/lib/seo';

export async function generateMetadata({ params }: PageProps<'/[locale]/entrar/verificar'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.verify' });
  return privateMetadata(t('title'));
}

export default async function VerifyPage({
  params,
  searchParams,
}: PageProps<'/[locale]/entrar/verificar'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const next = safeNext(searchParam(await searchParams, 'next'));
  const status = await (await getAuth()).mfaStatus();
  // Sem sessão: volta ao login. Já verificado (ou sem segundo fator): segue.
  if (!status.ok) redirect({ href: signInPath(next), locale });
  else if (status.data.current === 'aal2' || status.data.next === 'aal1') {
    redirect({ href: next, locale });
  }
  const t = await getTranslations('auth.verify');

  return (
    <AuthCard
      title={t('title')}
      intro={t('intro')}
      footer={
        <form action={signOutAction}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className={buttonVariants({ variant: 'link' })}>
            {t('otherAccount')}
          </button>
        </form>
      }
    >
      <ClientMessages namespaces={AUTH_CLIENT_NAMESPACES}>
        <VerifyForm next={next} />
      </ClientMessages>
    </AuthCard>
  );
}
