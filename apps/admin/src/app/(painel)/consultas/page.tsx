import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
  ConsultationListScreen,
  isConsultationPhase,
} from '@republica/management/components/consultation-screens';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Consultas da plataforma (entrega 2.7b): rascunhos, abertas e fechadas, mais recentes
 * primeiro. Só com `consultation:manage` (a API volta a verificar cada pedido). O ecrã é o
 * mesmo do painel das organizações.
 */
export default async function ConsultationsPage({ searchParams }: PageProps<'/consultas'>) {
  const query = await searchParams;
  const fase = first(query.fase);
  const phase = isConsultationPhase(fase) ? fase : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'consultations');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.consultations
        .list({ ...(phase && { phase }), ...(cursor && { cursor }) })
        .catch(() => null)
    : null;
  return (
    <ConsultationListScreen
      base="/consultas"
      allowed={allowed}
      page={page}
      phase={phase}
      cursor={cursor}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
