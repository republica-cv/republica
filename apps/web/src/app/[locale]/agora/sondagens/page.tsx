import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { PollList } from '@/components/polls/poll-list';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';

const PATH = '/agora/sondagens';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/sondagens'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'polls' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Sondagens da plataforma (entregas 2.6b e 3B.7): abertas ou fechadas, mais recentes
 * primeiro. As de cada organização estão na página dela. Só com a flag `polls`.
 */
export default async function PollsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/sondagens'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'polls')) notFound();
  const t = await getTranslations('polls');
  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
      </PageHeader>
      <PollList locale={locale} query={await searchParams} />
    </PageShell>
  );
}
