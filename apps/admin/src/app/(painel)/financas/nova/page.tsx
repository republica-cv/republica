import { FinanceNewScreen } from '@republica/management/components/finance-screens';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';
import { createFinanceAction } from '@/lib/finance/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('new') };
}

/** As contas da plataforma não levam documento de suporte (ela não tem documentos, 3B.8c). */
const DATA = { documents: [], party: false };

/**
 * Lançar uma entrada nas contas da plataforma (3B.9a): fica por confirmar até outra pessoa da
 * tesouraria a confirmar.
 */
export default async function NewFinancePage() {
  const me = await getMe();
  return (
    <FinanceNewScreen
      base="/financas"
      allowed={me !== null && canSee(me.permissions, 'finance')}
      action={createFinanceAction}
      data={DATA}
    />
  );
}
