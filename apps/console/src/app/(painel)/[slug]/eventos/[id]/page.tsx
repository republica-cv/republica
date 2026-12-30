import { webPath } from '@republica/deep-links';
import { EventDetailScreen } from '@republica/management/components/event-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { canManageEvents, isWritable, loadOrganization } from '@/lib/console/load';
import { eventCommandAction, updateEventAction } from '@/lib/console/participation';
import { loadOr404, loadTerritory } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Um evento da organização: editar, publicar, apagar o rascunho, cancelar com motivo (avisa
 * quem se inscreveu) e ver quem se inscreveu (ver a lista fica na auditoria, API).
 */
export default async function EventPage({
  params,
  searchParams,
}: PageProps<'/[slug]/eventos/[id]'>) {
  const { slug, id } = await params;
  const org = await loadOrganization(slug);
  if (!org) return null;
  if (!canManageEvents(org)) notFound();
  const query = await searchParams;
  const api = (await authedApi()).console.events(org.slug);
  const event = await loadOr404(() => api.get(id));
  const showAttendees = first(query.inscritos) === '1';
  const attendees = showAttendees
    ? await api.attendees(event.id, { limit: 100 }).catch(() => null)
    : null;
  return (
    <EventDetailScreen
      base={`/${org.slug}/eventos`}
      event={event}
      owner="organization"
      done={first(query.feito)}
      error={first(query.erro)}
      updateAction={updateEventAction}
      commandAction={eventCommandAction}
      territory={await loadTerritory()}
      attendees={attendees}
      showAttendees={showAttendees}
      siteUrl={`${config.webUrl}${webPath({ kind: 'event', slug: event.slug })}`}
      hidden={{ slug: org.slug }}
      writable={isWritable(org)}
    />
  );
}
