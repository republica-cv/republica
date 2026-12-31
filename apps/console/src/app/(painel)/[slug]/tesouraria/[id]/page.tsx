import { sectionPath } from '@republica/deep-links';
import { FinanceDetailScreen } from '@republica/management/components/finance-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { financeCommandAction, updateFinanceAction } from '@/lib/console/finance';
import { canManageFinance, isWritable, loadOrganization } from '@/lib/console/load';
import { loadFinanceFormData, loadOr404 } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Uma entrada das contas da organização: editar enquanto está por confirmar, confirmar (só
 * outra pessoa que não quem preparou), apagar por confirmar e anular publicada com motivo.
 * Quem confirma vê os avisos da lei que quem lançou aceitou.
 */
export default async function FinanceEntryPage({
  params,
  searchParams,
}: PageProps<'/[slug]/tesouraria/[id]'>) {
  const { slug, id } = await params;
  const org = await loadOrganization(slug);
  if (!org) return null;
  if (!canManageFinance(org)) notFound();
  const query = await searchParams;
  const entry = await loadOr404(async () => (await authedApi()).console.finance(org.slug).get(id));
  return (
    <FinanceDetailScreen
      base={`/${org.slug}/tesouraria`}
      entry={entry}
      done={first(query.feito)}
      error={first(query.erro)}
      updateAction={updateFinanceAction}
      commandAction={financeCommandAction}
      data={await loadFinanceFormData(org)}
      siteUrl={`${config.webUrl}${sectionPath('transparency', org.slug)}/entradas`}
      hidden={{ slug: org.slug }}
      writable={isWritable(org)}
    />
  );
}
