import { ApiClientError } from '@republica/api-client';
import {
  ConsultationReportScreen,
  type ReportFailure,
} from '@republica/management/components/consultation-screens';
import type { ConsultationReport } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { canManageConsultations, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('report') };
}

/** Relatório de uma consulta fechada da organização (abrir fica na auditoria, API). */
export default async function ReportPage({
  params,
}: PageProps<'/[slug]/consultas/[id]/relatorio'>) {
  const { slug, id } = await params;
  const org = await loadOrganization(slug);
  if (!org) return null;
  if (!canManageConsultations(org)) notFound();
  let report: ConsultationReport | null = null;
  let failure: ReportFailure | null = null;
  try {
    report = await (await authedApi()).console.consultations(org.slug).report(id);
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 404) notFound();
    failure =
      e instanceof ApiClientError && e.details[0]?.issue === 'not_closed'
        ? 'not_closed'
        : 'unavailable';
  }
  return (
    <ConsultationReportScreen
      base={`/${org.slug}/consultas`}
      id={id}
      report={report}
      failure={failure}
    />
  );
}
