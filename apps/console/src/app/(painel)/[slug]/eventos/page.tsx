import { EventListScreen, isEventStatus } from '@republica/management/components/event-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { canManageEvents, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Eventos da organização (3B.8b): rascunhos, publicados e cancelados. Só para quem tem
 * `event:manage` nela (a direção e os editores); a API volta a verificar. O ecrã é o mesmo do
 * painel da plataforma.
 */
export default async function EventsPage({ params, searchParams }: PageProps<'/[slug]/eventos'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canManageEvents(org)) notFound();
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isEventStatus(estado) ? estado : undefined;
  const cursor = first(query.cursor);
  const page = await (
    await authedApi()
  ).console
    .events(org.slug)
    .list({ ...(status && { status }), ...(cursor && { cursor }) })
    .catch(() => null);
  return (
    <EventListScreen
      base={`/${org.slug}/eventos`}
      allowed
      page={page}
      status={status}
      cursor={cursor}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
