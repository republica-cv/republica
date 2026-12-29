import { buttonVariants } from '@republica/ui';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { SignInForm } from '@republica/management/components/auth';
import { AuthCard } from '@republica/management/components/auth-card';
import { safeNext } from '@/lib/auth/paths';
import { getMe } from '@/lib/auth/server';
import { signInAction } from '@/lib/auth/actions';
import { config } from '@/lib/config';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.signIn');
  return { title: t('title') };
}

export default async function SignInPage({ searchParams }: PageProps<'/entrar'>) {
  const next = safeNext((await searchParams).next);
  // Já com sessão: a porta do painel das organizações decide o passo seguinte (MFA, acesso…).
  if (await getMe()) redirect(next);
  const t = await getTranslations();
  return (
    <AuthCard
      title={t('auth.signIn.title')}
      intro={t('console.signIn.intro')}
      footer={
        // O painel só entra com password: quem a esqueceu ou entrou sempre com o Google
        // define-a no site (recuperação por email) e volta.
        <>
          <p className="text-body-sm text-fg-muted">{t('console.signIn.noPassword')}</p>
          <a
            href={`${config.webUrl}/recuperar-password`}
            className={buttonVariants({ variant: 'link' })}
          >
            {t('console.signIn.setPassword')}
          </a>
        </>
      }
    >
      <SignInForm next={next} action={signInAction} />
    </AuthCard>
  );
}
