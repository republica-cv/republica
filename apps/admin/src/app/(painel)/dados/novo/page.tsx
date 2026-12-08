import { ErrorState } from '@republica/ui';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { IndicatorForm } from '@/components/indicator-form';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.observatory');
  return { title: t('new') };
}

/** Novo indicador em rascunho: com fonte e metodologia desde o início. */
export default async function NewIndicatorPage() {
  const t = await getTranslations('admin.observatory');
  const te = await getTranslations('admin.editor');
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'data');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Link
        href="/dados"
        className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {te('back')}
      </Link>
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <IndicatorForm indicator={null} />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
  );
}
