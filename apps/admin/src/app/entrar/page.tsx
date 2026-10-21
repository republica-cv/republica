import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { SignInForm } from '@/components/auth';
import { AuthCard } from '@/components/auth-card';
import { safeNext } from '@/lib/auth/paths';
import { getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.signIn');
  return { title: t('title') };
}

export default async function SignInPage({ searchParams }: PageProps<'/entrar'>) {
  const next = safeNext((await searchParams).next);
  // Já com sessão: a porta do painel decide o passo seguinte (MFA, acesso…).
  if (await getMe()) redirect(next);
  const t = await getTranslations();
  return (
    <AuthCard title={t('auth.signIn.title')} intro={t('admin.signIn.intro')}>
      <SignInForm next={next} />
    </AuthCard>
  );
}
