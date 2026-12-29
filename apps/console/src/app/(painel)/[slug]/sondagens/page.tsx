import { isPollPhase, PollListScreen } from '@republica/management/components/poll-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { canManagePolls, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.polls');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Sondagens da organização (3B.7b): rascunhos, abertas e fechadas. Só para quem tem
 * `poll:manage` nela (a direção e os editores); a API volta a verificar. O ecrã é o mesmo do
 * painel da plataforma.
 */
export default async function PollsPage({ params, searchParams }: PageProps<'/[slug]/sondagens'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canManagePolls(org)) notFound();
  const query = await searchParams;
  const fase = first(query.fase);
  const phase = isPollPhase(fase) ? fase : undefined;
  const cursor = first(query.cursor);
  const page = await (
    await authedApi()
  ).console
    .polls(org.slug)
    .list({ ...(phase && { phase }), ...(cursor && { cursor }) })
    .catch(() => null);
  return (
    <PollListScreen
      base={`/${org.slug}/sondagens`}
      allowed
      page={page}
      phase={phase}
      cursor={cursor}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
