import { FinanceNewScreen } from '@republica/management/components/finance-screens';
import { ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { createFinanceAction } from '@/lib/console/finance';
import { canManageFinance, isWritable, loadOrganization } from '@/lib/console/load';
import { loadFinanceFormData } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('new') };
}

/**
 * Lançar uma entrada nas contas da organização: fica por confirmar até outra pessoa da
 * tesouraria ou da direção a confirmar. Nos partidos, o formulário lembra as regras da lei.
 */
export default async function NewFinancePage({ params }: PageProps<'/[slug]/tesouraria/nova'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null;
  if (!canManageFinance(org)) notFound();
  if (!isWritable(org)) {
    const te = await getTranslations('admin.editor.errors');
    return <ErrorState message={te('readOnly')} />;
  }
  return (
    <FinanceNewScreen
      base={`/${org.slug}/tesouraria`}
      allowed
      action={createFinanceAction}
      data={await loadFinanceFormData(org)}
      hidden={{ slug: org.slug }}
    />
  );
}
