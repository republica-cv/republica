import { AUTH_CLIENT_NAMESPACES } from '@/components/auth/auth-card';
import { ClientMessages } from '@/i18n/client-messages';
import { buttonVariants, ErrorState } from '@republica/ui';
import { ShieldCheck } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthCard, privateMetadata } from '@/components/auth/auth-card';
import { FormMessage } from '@/components/auth/fields';
import { MfaEnroll } from '@/components/auth/mfa-enroll';
import { Link, redirect } from '@/i18n/navigation';
import { signInPath, verifyPath } from '@/lib/auth/paths';
import { getAuth, requireMe } from '@/lib/auth/server';
import { searchParam } from '@/lib/seo';

const PATH = '/perfil/seguranca';

export async function generateMetadata({ params }: PageProps<'/[locale]/perfil/seguranca'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'mfaSetup' });
  return privateMetadata(t('title'));
}

export default async function SecurityPage({
  params,
  searchParams,
}: PageProps<'/[locale]/perfil/seguranca'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await requireMe(locale, PATH);
  const status = await (await getAuth()).mfaStatus();
  if (!status.ok) redirect({ href: signInPath(PATH), locale });
  const mfa = status.ok ? status.data : null;
  // Já tem segundo fator mas esta sessão ainda não o verificou.
  if (mfa && mfa.current === 'aal1' && mfa.next === 'aal2') {
    redirect({ href: verifyPath(PATH), locale });
  }
  const t = await getTranslations('mfaSetup');
  const active = mfa !== null && mfa.factors.length > 0;

  return (
    <AuthCard
      title={t('title')}
      intro={t('intro')}
      footer={
        <Link href="/perfil" className={buttonVariants({ variant: 'link' })}>
          {t('back')}
        </Link>
      }
    >
      {searchParam(await searchParams, 'ativada') && active && (
        <FormMessage tone="success">{t('done')}</FormMessage>
      )}
      {!mfa ? (
        <ErrorState message={t('title')} />
      ) : active ? (
        <p className="flex items-center gap-2 text-body text-fg">
          <ShieldCheck aria-hidden className="size-5 text-positive" />
          {t('active')}
        </p>
      ) : (
        <>
          {me.mfa.required && (
            <p className="rounded-md bg-caution/10 p-3 text-body-sm text-fg">{t('required')}</p>
          )}
          <ClientMessages namespaces={AUTH_CLIENT_NAMESPACES}>
            <MfaEnroll />
          </ClientMessages>
        </>
      )}
    </AuthCard>
  );
}
