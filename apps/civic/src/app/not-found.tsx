import { buttonVariants, EmptyState } from '@republica/ui';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Page } from '@/components/shell';

export default async function NotFound() {
  const t = await getTranslations('notFound');
  return (
    <Page>
      <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
      <EmptyState
        message={t('body')}
        action={
          <Link href="/" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            {t('back')}
          </Link>
        }
      />
    </Page>
  );
}
