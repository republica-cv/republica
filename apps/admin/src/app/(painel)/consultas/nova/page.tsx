import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ConsultationNewScreen } from '@republica/management/components/consultation-screens';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';
import { createConsultationAction } from '@/lib/consultations/actions';
import { loadConsultationFormData } from '@/lib/consultations/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('new') };
}

export default async function NewConsultationPage() {
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'consultations');
  return (
    <ConsultationNewScreen
      base="/consultas"
      allowed={allowed}
      owner="platform"
      action={createConsultationAction}
      formData={await loadConsultationFormData()}
    />
  );
}
