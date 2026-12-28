import { buttonVariants } from '@republica/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

/** Página inexistente, ou organização onde a pessoa não tem papel (não se revela qual). */
export default async function NotFound() {
  const t = await getTranslations('notFound');
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-16 focus:outline-none"
    >
      <h1 className="font-heading text-h2 text-fg">{t('title')}</h1>
      <p className="text-body text-fg-muted">{t('body')}</p>
      <Link href="/" className={buttonVariants({ variant: 'secondary' })}>
        {t('back')}
      </Link>
    </main>
  );
}
