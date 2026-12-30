import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EventNewScreen } from '@republica/management/components/event-screens';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';
import { loadTerritory } from '@/lib/cms/load';
import { createEventAction } from '@/lib/events/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('new') };
}

export default async function NewEventPage() {
  const me = await getMe();
  return (
    <EventNewScreen
      base="/eventos"
      allowed={me !== null && canSee(me.permissions, 'events')}
      owner="platform"
      action={createEventAction}
      territory={await loadTerritory()}
    />
  );
}
