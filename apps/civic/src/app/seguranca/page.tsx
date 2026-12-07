import { buttonVariants } from '@republica/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthCard } from '@/components/auth-card';
import { config } from '@/lib/config';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('civic.security');
  return { title: t('title') };
}

/**
 * Conta com papel na equipa e sem segundo fator: a ativação do MFA faz-se no site (com o
 * código QR); depois volta a entrar aqui.
 */
export default async function SecurityPage() {
  const t = await getTranslations('civic.security');
  return (
    <AuthCard title={t('title')} intro={t('body')}>
      <a
        href={`${config.webUrl}/perfil/seguranca`}
        className={buttonVariants({ variant: 'primary' })}
      >
        {t('link')}
      </a>
    </AuthCard>
  );
}
