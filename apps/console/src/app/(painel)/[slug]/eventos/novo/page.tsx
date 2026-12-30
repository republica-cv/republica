import { ErrorState } from '@republica/ui';
import { EventNewScreen } from '@republica/management/components/event-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { canManageEvents, isWritable, loadOrganization } from '@/lib/console/load';
import { createEventAction } from '@/lib/console/participation';
import { loadTerritory } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('new') };
}

/** Novo evento da organização: quem se inscreve e quem o vê escolhem-se aqui (3B.8). */
export default async function NewEventPage({ params }: PageProps<'/[slug]/eventos/novo'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null;
  if (!canManageEvents(org)) notFound();
  if (!isWritable(org)) {
    const te = await getTranslations('admin.editor.errors');
    return <ErrorState message={te('readOnly')} />;
  }
  return (
    <EventNewScreen
      base={`/${org.slug}/eventos`}
      allowed
      owner="organization"
      action={createEventAction}
      territory={await loadTerritory()}
      hidden={{ slug: org.slug }}
    />
  );
}
