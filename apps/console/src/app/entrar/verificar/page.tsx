import { buttonVariants } from '@republica/ui';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { VerifyForm } from '@republica/management/components/auth';
import { AuthCard } from '@republica/management/components/auth-card';
import { signOutAction } from '@/lib/auth/actions';
import { safeNext, signInPath } from '@/lib/auth/paths';
import { getAuth } from '@/lib/auth/server';
import { verifyTotpAction } from '@/lib/auth/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.verify');
  return { title: t('title') };
}

export default async function VerifyPage({ searchParams }: PageProps<'/entrar/verificar'>) {
  const next = safeNext((await searchParams).next);
  const status = await (await getAuth()).mfaStatus();
  if (!status.ok) redirect(signInPath(next));
  if (status.data.current === 'aal2' || status.data.next === 'aal1') redirect(next);
  const t = await getTranslations('auth.verify');
  return (
    <AuthCard
      title={t('title')}
      intro={t('intro')}
      footer={
        <form action={signOutAction}>
          <button type="submit" className={buttonVariants({ variant: 'link' })}>
            {t('otherAccount')}
          </button>
        </form>
      }
    >
      <VerifyForm next={next} action={verifyTotpAction} />
    </AuthCard>
  );
}
