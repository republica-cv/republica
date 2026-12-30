import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ConsultationDetailScreen } from '@republica/management/components/consultation-screens';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';
import { consultationCommandAction, updateConsultationAction } from '@/lib/consultations/actions';
import { loadConsultationFormData } from '@/lib/consultations/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Uma consulta da plataforma (entrega 2.7b). Rascunho: editar, publicar ou apagar.
 * Publicada: só leitura, com "fechar agora" e o relatório depois de fechar.
 */
export default async function ConsultationPage({
  params,
  searchParams,
}: PageProps<'/consultas/[id]'>) {
  const { id } = await params;
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'consultations');
  const consultation = allowed
    ? await loadOr404(async () => (await authedApi()).admin.consultations.get(id))
    : null;
  return (
    <ConsultationDetailScreen
      base="/consultas"
      consultation={consultation}
      owner="platform"
      done={first(query.feito)}
      error={first(query.erro)}
      updateAction={updateConsultationAction}
      commandAction={consultationCommandAction}
      formData={consultation?.phase === 'draft' ? await loadConsultationFormData() : null}
    />
  );
}
