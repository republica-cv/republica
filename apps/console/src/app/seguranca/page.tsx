import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { MfaEnroll } from '@republica/management/components/auth';
import { AuthCard } from '@republica/management/components/auth-card';
import { signInPath, verifyPath } from '@/lib/auth/paths';
import { getAuth, getMe } from '@/lib/auth/server';
import { confirmMfaEnrollAction, startMfaEnrollAction } from '@/lib/auth/actions';

const PATH = '/seguranca';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('mfaSetup');
  return { title: t('title') };
}

/** Ativação obrigatória do MFA para quem ainda não o tem. Quem já tem segue para o painel das organizações. */
export default async function SecurityPage() {
  const me = await getMe();
  if (!me) redirect(signInPath(PATH));
  const status = await (await getAuth()).mfaStatus();
  if (!status.ok) redirect(signInPath(PATH));
  if (status.data.factors.length > 0) {
    redirect(status.data.current === 'aal2' ? '/' : verifyPath('/'));
  }
  const t = await getTranslations('mfaSetup');
  return (
    <AuthCard title={t('title')} intro={t('intro')}>
      {me.mfa.required && (
        <p className="rounded-md bg-caution/10 p-3 text-body-sm text-fg">{t('required')}</p>
      )}
      <MfaEnroll startAction={startMfaEnrollAction} confirmAction={confirmMfaEnrollAction} />
    </AuthCard>
  );
}
