import {
  ConsultationListScreen,
  isConsultationPhase,
} from '@republica/management/components/consultation-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { canManageConsultations, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Consultas da organização (3B.7b): rascunhos, abertas e fechadas. Só para quem tem
 * `consultation:manage` nela (a direção e os editores); a API volta a verificar.
 */
export default async function ConsultationsPage({
  params,
  searchParams,
}: PageProps<'/[slug]/consultas'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null;
  if (!canManageConsultations(org)) notFound();
  const query = await searchParams;
  const fase = first(query.fase);
  const phase = isConsultationPhase(fase) ? fase : undefined;
  const cursor = first(query.cursor);
  const page = await (
    await authedApi()
  ).console
    .consultations(org.slug)
    .list({ ...(phase && { phase }), ...(cursor && { cursor }) })
    .catch(() => null);
  return (
    <ConsultationListScreen
      base={`/${org.slug}/consultas`}
      allowed
      page={page}
      phase={phase}
      cursor={cursor}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
