import { webPath } from '@republica/deep-links';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EventDetailScreen } from '@republica/management/components/event-screens';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404, loadTerritory } from '@/lib/cms/load';
import { config } from '@/lib/config';
import { eventCommandAction, updateEventAction } from '@/lib/events/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Um evento da plataforma (entrega 2.9b): editar, publicar, apagar o rascunho, cancelar com
 * motivo (avisa quem se inscreveu) e ver quem se inscreveu (ver a lista fica na auditoria).
 */
export default async function EventPage({ params, searchParams }: PageProps<'/eventos/[id]'>) {
  const { id } = await params;
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'events');
  const api = allowed ? (await authedApi()).admin.events : null;
  const event = api ? await loadOr404(() => api.get(id)) : null;
  const showAttendees = first(query.inscritos) === '1';
  const attendees =
    api && event && showAttendees
      ? await api.attendees(event.id, { limit: 100 }).catch(() => null)
      : null;
  return (
    <EventDetailScreen
      base="/eventos"
      event={event}
      owner="platform"
      done={first(query.feito)}
      error={first(query.erro)}
      updateAction={updateEventAction}
      commandAction={eventCommandAction}
      territory={await loadTerritory()}
      attendees={attendees}
      showAttendees={showAttendees}
      siteUrl={event ? `${config.webUrl}${webPath({ kind: 'event', slug: event.slug })}` : ''}
    />
  );
}
