import {
  FinanceListScreen,
  isFinanceStatus,
} from '@republica/management/components/finance-screens';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Tesouraria da plataforma (entrega 3.2c): as contas dela (3B.9a), por confirmar, publicadas
 * e anuladas. Só com `finance:manage` (a API volta a verificar). O ecrã é o mesmo do painel
 * das organizações.
 */
export default async function FinancePage({ searchParams }: PageProps<'/financas'>) {
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isFinanceStatus(estado) ? estado : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'finance');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.finance
        .list({ ...(status && { status }), ...(cursor && { cursor }) })
        .catch(() => null)
    : null;
  return (
    <FinanceListScreen
      base="/financas"
      allowed={allowed}
      page={page}
      status={status}
      cursor={cursor}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
