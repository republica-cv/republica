import { ErrorState } from '@republica/ui';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { FinanceForm } from '@republica/management/components/finance-form';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';
import { loadPublishedDocuments } from '@/lib/finance/documents';
import { createFinanceAction } from '@/lib/finance/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('new') };
}

/** Lançar uma entrada: fica por confirmar até outra pessoa da tesouraria a confirmar. */
export default async function NewFinancePage() {
  const t = await getTranslations('admin.finance');
  const te = await getTranslations('admin.editor');
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'finance');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Link
        href="/financas"
        className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {te('back')}
      </Link>
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <FinanceForm
          entry={null}
          documents={await loadPublishedDocuments()}
          action={createFinanceAction}
        />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
  );
}
