import { Card, EmptyState, ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EventItem } from '@/components/agenda/items';
import { ListTabs } from '@/components/content/tabs';
import { ComingSoon } from '@/components/content/coming-soon';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { CursorPagination } from '@/components/content/pagination';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath } from '@republica/deep-links';

const PATH = sectionPath('agenda');

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/agenda'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agenda' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Agenda (entrega 2.9b): os eventos que vêm aí (por data) ou os que passaram. Sem cache:
 * com sessão, mostra em que eventos me inscrevi. Sem a flag `events`, continua "em
 * construção".
 */
export default async function AgendaPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/agenda'>) {
  const { locale, slug: org } = await params;
  await requireSection(locale, org, 'agenda');
  setRequestLocale(locale);
  const tNav = await getTranslations('nav');
  if (!isFlagOn(await getFlags(locale), 'events')) return <ComingSoon label={tNav('agenda')} />;
  const t = await getTranslations('agenda');
  const query = await searchParams;
  const past = searchParam(query, 'quando') === 'passados';
  const cursor = searchParam(query, 'cursor');
  const page = await load(async () =>
    (await authedApi(locale)).events.list({
      when: past ? 'past' : 'upcoming',
      limit: 20,
      ...(cursor && { cursor }),
    }),
  );

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]} />
      <ListTabs
        label={t('tabs.label')}
        tabs={[
          { key: 'upcoming', label: t('tabs.upcoming'), href: PATH, active: !past },
          {
            key: 'past',
            label: t('tabs.past'),
            href: `${PATH}?quando=passados`,
            active: past,
          },
        ]}
      />
      <Card className="p-5">
        {!page.ok ? (
          <ErrorState message={t('error')} />
        ) : page.data.data.length === 0 ? (
          <EmptyState message={t(past ? 'empty.past' : 'empty.upcoming')} />
        ) : (
          <ul className="divide-y divide-line">
            {page.data.data.map((event) => (
              <li key={event.id} className="py-4 first:pt-0 last:pb-0">
                <EventItem event={event} headingLevel={2} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {page.ok && (
        <CursorPagination
          path={PATH}
          filters={{ quando: past ? 'passados' : undefined }}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </PageShell>
  );
}
