import { ErrorState } from '@republica/ui';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { OpportunityForm } from '@republica/management/components/opportunity-form';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';
import { loadTerritory } from '@/lib/cms/load';
import { createOpportunityAction } from '@/lib/volunteering/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.volunteering');
  return { title: t('new') };
}

export default async function NewOpportunityPage() {
  const t = await getTranslations('admin.volunteering');
  const te = await getTranslations('admin.editor');
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'volunteering');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Link
        href="/voluntariado"
        className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {te('back')}
      </Link>
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <OpportunityForm
          opportunity={null}
          territory={await loadTerritory()}
          action={createOpportunityAction}
        />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
  );
}
