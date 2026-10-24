import { buttonVariants } from '@republica/ui';
import { CloudOff } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { RetryButton } from '@/components/pwa/retry-button';
import { Link } from '@/i18n/navigation';

/**
 * Página mostrada pelo service worker quando não há rede e a página pedida não
 * está guardada. Estática (sem pedidos à API), pré-guardada na instalação.
 */
export const dynamic = 'force-static';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/offline'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pwa.offlinePage' });
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default async function OfflinePage({ params }: PageProps<'/[locale]/offline'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pwa.offlinePage');
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-5 px-4 py-20 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-fg/10 text-fg">
        <CloudOff aria-hidden className="size-7" />
      </span>
      <h1 className="font-editorial text-h1 text-fg">{t('title')}</h1>
      <p className="text-body text-fg-muted">{t('body')}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <RetryButton label={t('retry')} />
        <Link href="/" className={buttonVariants({ variant: 'secondary' })}>
          {t('home')}
        </Link>
      </div>
    </div>
  );
}
