import { Button } from '@republica/ui';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export default async function NotFound() {
  const t = await getTranslations('notFound');
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 px-4 py-20 text-center">
      <p className="font-heading text-h1 text-fg-muted" aria-hidden>
        404
      </p>
      <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
      <p className="text-body text-fg-muted">{t('body')}</p>
      <Button asChild>
        <Link href="/">{t('back')}</Link>
      </Button>
    </div>
  );
}
