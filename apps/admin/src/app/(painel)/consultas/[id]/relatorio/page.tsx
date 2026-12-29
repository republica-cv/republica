import { ApiClientError } from '@republica/api-client';
import type { ConsultationReport } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
  ConsultationReportScreen,
  type ReportFailure,
} from '@republica/management/components/consultation-screens';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('report') };
}

/**
 * Relatório de uma consulta fechada da plataforma (entrega 2.7b): resultados por pergunta e
 * os comentários anónimos, sem ordem temporal. Abrir o relatório fica na auditoria (API).
 */
export default async function ReportPage({ params }: PageProps<'/consultas/[id]/relatorio'>) {
  const { id } = await params;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'consultations');
  let report: ConsultationReport | null = null;
  let failure: ReportFailure | null = allowed ? null : 'forbidden';
  if (allowed) {
    try {
      report = await (await authedApi()).admin.consultations.report(id);
    } catch (e) {
      failure =
        e instanceof ApiClientError && e.details[0]?.issue === 'not_closed'
          ? 'not_closed'
          : 'unavailable';
    }
  }
  return <ConsultationReportScreen base="/consultas" id={id} report={report} failure={failure} />;
}
