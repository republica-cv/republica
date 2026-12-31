import {
  FinanceListScreen,
  isFinanceStatus,
} from '@republica/management/components/finance-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { canManageFinance, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * As contas da organização (3B.9b): por confirmar, publicadas e anuladas. Só para quem tem
 * `finance:manage` nela (a tesouraria e a direção); a API volta a verificar. O ecrã é o mesmo
 * do painel da plataforma.
 */
export default async function FinancePage({
  params,
  searchParams,
}: PageProps<'/[slug]/tesouraria'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canManageFinance(org)) notFound();
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isFinanceStatus(estado) ? estado : undefined;
  const cursor = first(query.cursor);
  const page = await (
    await authedApi()
  ).console
    .finance(org.slug)
    .list({ ...(status && { status }), ...(cursor && { cursor }) })
    .catch(() => null);
  return (
    <FinanceListScreen
      base={`/${org.slug}/tesouraria`}
      allowed
      page={page}
      status={status}
      cursor={cursor}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
