import { shareUrl } from '@republica/deep-links';
import { formatEventStart } from '@republica/localization/format';
import { ErrorState } from '@republica/ui';
import { CalendarDays, FileText, HandHeart } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ShareButton } from '@/components/content/share-button';
import { DemoNote, Section, TeamAndContact } from '@/components/territory/units';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { eventPath } from '@/lib/agenda/paths';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';
import { loadChapter } from '@/lib/territory/data';
import { chapterPath, islandPath, municipalityPath, TERRITORY_PATH } from '@/lib/territory/paths';
import { opportunityPath } from '@/lib/volunteering/paths';
import { webPath } from '@republica/deep-links';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/territorio/nucleos/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'territory' });
  const c = await loadChapter(locale, slug);
  if (!c || c === 'error') return { title: t('chapter') };
  return {
    title: c.name,
    ...(c.description && { description: c.description }),
    alternates: pageAlternates(chapterPath(slug), locale, { translations: false }),
  };
}

function LinkList({
  items,
  empty,
  icon,
}: {
  items: { key: string; href: string; title: string; detail?: string }[];
  empty: string;
  icon: ReactNode;
}) {
  if (items.length === 0) return <p className="text-body-sm text-fg-muted">{empty}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {items.map((i) => (
        <li key={i.key} className="flex items-start gap-2">
          <span aria-hidden className="mt-3 text-fg-muted [&>svg]:size-5">
            {icon}
          </span>
          <span className="flex flex-col">
            <Link
              href={i.href}
              className="inline-flex min-h-11 items-center text-body font-semibold text-link hover:underline"
            >
              {i.title}
            </Link>
            {i.detail && <span className="text-body-sm text-fg-muted">{i.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Um núcleo local (entrega 3.3b): o que faz, onde (concelho e ilha, nunca a morada de
 * ninguém), as funções da equipa sem nomes, o email do núcleo e o que acontece no
 * concelho (próximos eventos, propostas e voluntariado). Público e em cache. Só com a
 * flag `territory`.
 */
export default async function ChapterPage({
  params,
}: PageProps<'/[locale]/territorio/nucleos/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'territory')) notFound();
  const c = await loadChapter(locale, slug);
  if (!c) notFound();
  const t = await getTranslations('territory');

  if (c === 'error') {
    return (
      <PageShell>
        <PageHeader
          title={t('chapter')}
          crumbs={[{ label: t('title'), href: TERRITORY_PATH }, { label: t('chapter') }]}
        />
        <ErrorState message={t('error')} />
      </PageShell>
    );
  }

  const municipality = c.municipality.name;
  return (
    <PageShell>
      <PageHeader
        title={c.name}
        crumbs={[
          { label: t('title'), href: TERRITORY_PATH },
          { label: c.region.name, href: islandPath(c.region.slug) },
          { label: municipality, href: municipalityPath(c.region.slug, c.municipality.slug) },
          { label: c.name },
        ]}
      >
        <p className="text-body-sm font-semibold text-fg-muted">
          {t('chapter')} · {t('where', { municipality, island: c.region.name })}
        </p>
        {c.description && <p className="max-w-3xl text-body text-fg">{c.description}</p>}
        {c.isDemo && <DemoNote>{t('demo')}</DemoNote>}
        <ClientMessages namespaces={['share']}>
          <ShareButton
            url={shareUrl(config.siteUrl, { kind: 'chapter', slug: c.slug })}
            title={c.name}
          />
        </ClientMessages>
      </PageHeader>

      <TeamAndContact functions={c.functions} email={c.email} noContact={t('noContact')} />

      <div className="grid gap-8 desktop:grid-cols-3">
        <Section id="eventos" title={t('events', { municipality })}>
          <LinkList
            empty={t('noEvents')}
            icon={<CalendarDays />}
            items={c.events.map((e) => ({
              key: e.slug,
              href: eventPath(e.slug),
              title: e.title,
              detail: formatEventStart(e.startsAt, locale, e.timeZone),
            }))}
          />
        </Section>
        <Section id="propostas" title={t('proposals', { municipality })}>
          <LinkList
            empty={t('noProposals')}
            icon={<FileText />}
            items={c.proposals.map((p) => ({
              key: p.slug,
              href: webPath({ kind: 'proposal', slug: p.slug }),
              title: p.title,
            }))}
          />
        </Section>
        <Section id="voluntariado" title={t('opportunities', { municipality })}>
          <LinkList
            empty={t('noOpportunities')}
            icon={<HandHeart />}
            items={c.opportunities.map((o) => ({
              key: o.slug,
              href: opportunityPath(o.slug),
              title: o.title,
            }))}
          />
        </Section>
      </div>
    </PageShell>
  );
}
