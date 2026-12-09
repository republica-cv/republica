import { Card, EmptyState, ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { TerritoryMap } from '@/components/territory/map';
import { ChapterList, Section } from '@/components/territory/units';
import { load, serverApi } from '@/lib/api';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';
import { findPlace } from '@/lib/territory/data';
import { islandPath, municipalityPath, TERRITORY_PATH } from '@/lib/territory/paths';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/territorio/[ilha]/[concelho]'>): Promise<Metadata> {
  const { locale, ilha, concelho } = await params;
  const t = await getTranslations({ locale, namespace: 'territory' });
  const place = await findPlace(locale, ilha, concelho);
  if (!place || place === 'error' || !place.municipality) return { title: t('title') };
  return {
    title: place.municipality.name,
    description: t('municipalityIntro', {
      municipality: place.municipality.name,
      island: place.region.name,
    }),
    alternates: pageAlternates(municipalityPath(ilha, concelho), locale),
  };
}

/**
 * Um concelho (entrega 3.3b): onde fica na ilha e os núcleos publicados. Público e em
 * cache. Só com a flag `territory`.
 */
export default async function MunicipalityPage({
  params,
}: PageProps<'/[locale]/territorio/[ilha]/[concelho]'>) {
  const { locale, ilha, concelho } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'territory')) notFound();
  const place = await findPlace(locale, ilha, concelho);
  if (!place) notFound();
  const t = await getTranslations('territory');

  if (place === 'error' || !place.municipality) {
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

  const { region, municipality, summary } = place;
  const chapters = await load(() =>
    serverApi(locale).chapters.list({ region: region.slug, municipality: municipality.slug }),
  );

  return (
    <PageShell>
      <PageHeader
        title={municipality.name}
        intro={t('municipalityIntro', { municipality: municipality.name, island: region.name })}
        crumbs={[
          { label: t('title'), href: TERRITORY_PATH },
          { label: region.name, href: islandPath(region.slug) },
          { label: municipality.name },
        ]}
      />

      <div className="grid gap-8 desktop:grid-cols-[2fr_3fr]">
        <Card className="self-start p-4 tablet:p-6">
          <TerritoryMap summary={summary} island={region.slug} current={municipality.slug} />
        </Card>

        <Section id="nucleos" title={t('chaptersIn', { place: municipality.name })}>
          {!chapters.ok ? (
            <ErrorState message={t('error')} />
          ) : chapters.data.data.length === 0 ? (
            <EmptyState message={t('noChapters')} />
          ) : (
            <ChapterList
              chapters={chapters.data.data}
              label={t('chaptersIn', { place: municipality.name })}
            />
          )}
        </Section>
      </div>
    </PageShell>
  );
}
