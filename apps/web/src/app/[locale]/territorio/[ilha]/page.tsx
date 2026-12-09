import { Card, ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { TerritoryMap } from '@/components/territory/map';
import { ChapterList, Section } from '@/components/territory/units';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';
import { findPlace } from '@/lib/territory/data';
import { islandPath, municipalityPath, TERRITORY_PATH } from '@/lib/territory/paths';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/territorio/[ilha]'>): Promise<Metadata> {
  const { locale, ilha } = await params;
  const t = await getTranslations({ locale, namespace: 'territory' });
  const place = await findPlace(locale, ilha);
  if (!place || place === 'error') return { title: t('title') };
  return {
    title: place.region.name,
    description: t('islandIntro', { island: place.region.name }),
    alternates: pageAlternates(islandPath(ilha), locale),
  };
}

/**
 * Uma ilha (entrega 3.3b): o mapa dos seus concelhos e, em cada concelho, os núcleos
 * publicados. Público e em cache. Só com a flag `territory`.
 */
export default async function IslandPage({ params }: PageProps<'/[locale]/territorio/[ilha]'>) {
  const { locale, ilha } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'territory')) notFound();
  const place = await findPlace(locale, ilha);
  if (!place) notFound();
  const t = await getTranslations('territory');

  if (place === 'error') {
    return (
      <PageShell>
        <PageHeader
          title={t('title')}
          crumbs={[{ label: t('title'), href: TERRITORY_PATH }, { label: t('title') }]}
        />
        <ErrorState message={t('error')} />
      </PageShell>
    );
  }

  const { region, summary } = place;
  const chapters = await load(() => serverApi(locale).chapters.list({ region: region.slug }));

  return (
    <PageShell>
      <PageHeader
        title={region.name}
        intro={t('islandIntro', { island: region.name })}
        crumbs={[{ label: t('title'), href: TERRITORY_PATH }, { label: region.name }]}
      />

      <div className="grid gap-8 desktop:grid-cols-[2fr_3fr]">
        <Card className="self-start p-4 tablet:p-6">
          <TerritoryMap summary={summary} island={region.slug} />
        </Card>

        <Section id="concelhos" title={t('municipalities')}>
          {!chapters.ok ? (
            <ErrorState message={t('error')} />
          ) : (
            <ul className="flex flex-col gap-6">
              {region.municipalities.map((m) => {
                const here = chapters.data.data.filter((c) => c.municipality.slug === m.slug);
                return (
                  <li key={m.slug} className="flex flex-col gap-3">
                    <h3 className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <Link
                        href={municipalityPath(region.slug, m.slug)}
                        className="inline-flex min-h-11 items-center font-heading text-h5 text-link hover:underline"
                      >
                        {m.name}
                      </Link>
                      <span className="text-body-sm font-normal text-fg-muted">
                        {t('chaptersCount', { count: here.length })}
                      </span>
                    </h3>
                    {here.length > 0 && (
                      <ChapterList
                        chapters={here}
                        label={t('chaptersIn', { place: m.name })}
                        level={4}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </PageShell>
  );
}
