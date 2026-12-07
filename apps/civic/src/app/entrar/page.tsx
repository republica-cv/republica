import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { SignInForm } from '@/components/auth';
import { AuthCard } from '@/components/auth-card';
import { safeNext } from '@/lib/auth/paths';
import { getMe } from '@/lib/auth/server';
import { config } from '@/lib/config';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.signIn');
  return { title: t('title') };
}

/** Entrar com a conta da REPÚBLICA. Criar conta e recuperar a password fazem-se no site. */
export default async function SignInPage({ searchParams }: PageProps<'/entrar'>) {
  const next = safeNext((await searchParams).next);
  if (await getMe()) redirect(next);
  const t = await getTranslations();
  const link = 'text-body-sm text-link underline underline-offset-2';
  return (
    <AuthCard
      title={t('auth.signIn.title')}
      intro={t('civic.signIn.intro')}
      footer={
        <>
          <a href={`${config.webUrl}/criar-conta`} className={link}>
            {t('civic.signIn.noAccount')}
          </a>
          <a href={`${config.webUrl}/recuperar-password`} className={link}>
            {t('civic.signIn.forgot')}
          </a>
        </>
      }
    >
      <SignInForm next={next} />
    </AuthCard>
  );
}
