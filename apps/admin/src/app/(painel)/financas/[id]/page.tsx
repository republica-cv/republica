import { FinanceDetailScreen } from '@republica/management/components/finance-screens';
import { BackLink } from '@republica/management/components/poll-screens';
import { ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';
import { financeCommandAction, updateFinanceAction } from '@/lib/finance/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Uma entrada das contas da plataforma (entrega 3.2c): editar enquanto está por confirmar,
 * confirmar (só outra pessoa que não quem preparou), apagar por confirmar, anular publicada
 * com motivo. As contas da plataforma ainda não têm página no site (3B.9c).
 */
export default async function FinanceEntryPage({
  params,
  searchParams,
}: PageProps<'/financas/[id]'>) {
  const { id } = await params;
  const query = await searchParams;
  const me = await getMe();
  if (me === null || !canSee(me.permissions, 'finance')) {
    const t = await getTranslations('admin.finance');
    const te = await getTranslations('admin.editor');
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        <BackLink href="/financas" label={te('back')} />
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <ErrorState message={te('errors.forbidden')} />
      </div>
    );
  }
  const entry = await loadOr404(async () => (await authedApi()).admin.finance.get(id));
  return (
    <FinanceDetailScreen
      base="/financas"
      entry={entry}
      done={first(query.feito)}
      error={first(query.erro)}
      updateAction={updateFinanceAction}
      commandAction={financeCommandAction}
      data={{ documents: [], party: false }}
    />
  );
}
