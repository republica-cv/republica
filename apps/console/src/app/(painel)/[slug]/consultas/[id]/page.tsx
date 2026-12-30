import { ConsultationDetailScreen } from '@republica/management/components/consultation-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { canManageConsultations, isWritable, loadOrganization } from '@/lib/console/load';
import { consultationCommandAction, updateConsultationAction } from '@/lib/console/participation';
import { loadConsultationFormData, loadOr404 } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Uma consulta da organização: rascunho (editar, publicar, apagar) ou publicada (só leitura). */
export default async function ConsultationPage({
  params,
  searchParams,
}: PageProps<'/[slug]/consultas/[id]'>) {
  const { slug, id } = await params;
  const org = await loadOrganization(slug);
  if (!org) return null;
  if (!canManageConsultations(org)) notFound();
  const query = await searchParams;
  const consultation = await loadOr404(async () =>
    (await authedApi()).console.consultations(org.slug).get(id),
  );
  const writable = isWritable(org);
  return (
    <ConsultationDetailScreen
      base={`/${org.slug}/consultas`}
      consultation={consultation}
      owner="organization"
      done={first(query.feito)}
      error={first(query.erro)}
      updateAction={updateConsultationAction}
      commandAction={consultationCommandAction}
      formData={
        writable && consultation.phase === 'draft' ? await loadConsultationFormData(org.slug) : null
      }
      hidden={{ slug: org.slug }}
      writable={writable}
    />
  );
}
