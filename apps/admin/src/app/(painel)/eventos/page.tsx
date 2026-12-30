import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EventListScreen, isEventStatus } from '@republica/management/components/event-screens';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Eventos da plataforma (entrega 2.9b): rascunhos, publicados e cancelados, mais recentes
 * primeiro. Só com `event:manage` (a API volta a verificar cada pedido). O ecrã é o mesmo do
 * painel das organizações.
 */
export default async function EventsPage({ searchParams }: PageProps<'/eventos'>) {
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isEventStatus(estado) ? estado : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'events');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.events
        .list({ ...(status && { status }), ...(cursor && { cursor }) })
        .catch(() => null)
    : null;
  return (
    <EventListScreen
      base="/eventos"
      allowed={allowed}
      page={page}
      status={status}
      cursor={cursor}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
