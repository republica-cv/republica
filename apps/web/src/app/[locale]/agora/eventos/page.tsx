import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EventList } from '@/components/agenda/event-list';
import { ComingSoon } from '@/components/content/coming-soon';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';

const PATH = '/agora/eventos';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/eventos'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agenda' });
  return {
    title: t('title'),
    description: t('platformIntro'),
    alternates: pageAlternates(PATH, locale),
  };
}

/**
 * A agenda da plataforma (3B.8a): os eventos abertos a todos, que vêm aí ou que passaram. Os
 * de cada organização estão na página dela. Sem a flag `events`, continua "em construção".
 */
export default async function PlatformAgendaPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/eventos'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const tNav = await getTranslations('nav');
  if (!isFlagOn(await getFlags(locale), 'events')) return <ComingSoon label={tNav('agenda')} />;
  const t = await getTranslations('agenda');
  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('platformIntro')} crumbs={[{ label: t('title') }]} />
      <EventList locale={locale} query={await searchParams} />
    </PageShell>
  );
}
