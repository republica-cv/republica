import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RegisterForm } from '@/components/register-form';
import { prepareProofUploadAction, registerOrganizationAction } from '@/lib/console/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('console.register');
  return { title: t('title') };
}

/** «Registar uma organização» (3B.4b): qualquer conta pede; a equipa da plataforma verifica. */
export default async function RegisterPage() {
  const t = await getTranslations('console.register');
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-h2 text-fg">{t('title')}</h1>
        <p className="text-body text-fg-muted">{t('intro')}</p>
        <p className="rounded-md bg-caution/10 p-3 text-body-sm text-fg">{t('demo')}</p>
      </header>
      <RegisterForm action={registerOrganizationAction} prepareUpload={prepareProofUploadAction} />
    </div>
  );
}
