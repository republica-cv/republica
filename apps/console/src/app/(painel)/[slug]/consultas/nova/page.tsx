import { ErrorState } from '@republica/ui';
import { ConsultationNewScreen } from '@republica/management/components/consultation-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { canManageConsultations, isWritable, loadOrganization } from '@/lib/console/load';
import { createConsultationAction } from '@/lib/console/participation';
import { loadConsultationFormData } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('new') };
}

/** Nova consulta da organização, com o questionário, quem responde e quem a vê. */
export default async function NewConsultationPage({ params }: PageProps<'/[slug]/consultas/nova'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null;
  if (!canManageConsultations(org)) notFound();
  if (!isWritable(org)) {
    const te = await getTranslations('admin.editor.errors');
    return <ErrorState message={te('readOnly')} />;
  }
  return (
    <ConsultationNewScreen
      base={`/${org.slug}/consultas`}
      allowed
      owner="organization"
      action={createConsultationAction}
      formData={await loadConsultationFormData(org.slug)}
      hidden={{ slug: org.slug }}
    />
  );
}
