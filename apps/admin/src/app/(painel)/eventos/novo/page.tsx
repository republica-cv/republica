import { ErrorState } from '@republica/ui';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { EventForm } from '@republica/management/components/event-form';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';
import { loadTerritory } from '@/lib/cms/load';
import { createEventAction } from '@/lib/events/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('new') };
}

export default async function NewEventPage() {
  const t = await getTranslations('admin.events');
  const te = await getTranslations('admin.editor');
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'events');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Link
        href="/eventos"
        className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {te('back')}
      </Link>
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <EventForm
          event={null}
          territory={await loadTerritory()}
          action={createEventAction}
          owner="platform"
        />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
  );
}
