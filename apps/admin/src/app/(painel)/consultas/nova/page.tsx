import { ErrorState } from '@republica/ui';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ConsultationForm } from '@republica/management/components/consultation-form';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';
import { loadConsultationFormData } from '@/lib/consultations/load';
import { createConsultationAction } from '@/lib/consultations/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('new') };
}

export default async function NewConsultationPage() {
  const t = await getTranslations('admin.consultations');
  const te = await getTranslations('admin.editor');
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'consultations');
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <Link
        href="/consultas"
        className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {te('back')}
      </Link>
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <ConsultationForm
          consultation={null}
          action={createConsultationAction}
          {...await loadConsultationFormData()}
          owner="platform"
        />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
  );
}
