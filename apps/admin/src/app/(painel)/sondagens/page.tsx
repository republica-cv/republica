import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { isPollPhase, PollListScreen } from '@republica/management/components/poll-screens';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.polls');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Sondagens da plataforma (entrega 2.6b): rascunhos, abertas e fechadas, mais recentes
 * primeiro. Só com `poll:manage` (a API volta a verificar cada pedido). O ecrã é o mesmo do
 * painel das organizações.
 */
export default async function PollsPage({ searchParams }: PageProps<'/sondagens'>) {
  const query = await searchParams;
  const fase = first(query.fase);
  const phase = isPollPhase(fase) ? fase : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'polls');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.polls
        .list({ ...(phase && { phase }), ...(cursor && { cursor }) })
        .catch(() => null)
    : null;
  return (
    <PollListScreen
      base="/sondagens"
      allowed={allowed}
      page={page}
      phase={phase}
      cursor={cursor}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
