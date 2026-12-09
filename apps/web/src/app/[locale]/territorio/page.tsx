import { buttonVariants, Card, ErrorState } from '@republica/ui';
import { Globe2 } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { TerritoryMap } from '@/components/territory/map';
import { Section } from '@/components/territory/units';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';
import { DIASPORA_PATH, islandPath, municipalityPath, TERRITORY_PATH } from '@/lib/territory/paths';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/territorio'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'territory' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(TERRITORY_PATH, locale),
  };
}

/**
 * Território (entrega 3.3b): o mapa das ilhas (Natural Earth, sem terceiros) com os
 * concelhos que têm núcleo, a lista de ilhas e concelhos com o número de núcleos (a
 * navegação acessível) e a ligação à diáspora. Público e em cache. Só com a flag
 * `territory`.
 */
export default async function TerritoryPage({ params }: PageProps<'/[locale]/territorio'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'territory')) notFound();
  const t = await getTranslations('territory');
  const summary = await load(() => serverApi(locale).territorySummary());

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
      </PageHeader>

      {!summary.ok ? (
        <ErrorState message={t('error')} />
      ) : (
        <>
          <div className="grid gap-8 desktop:grid-cols-[3fr_2fr]">
            <Section id="mapa" title={t('map')}>
              <Card className="p-4 tablet:p-6">
                <TerritoryMap summary={summary.data} />
              </Card>
            </Section>

            <Section id="ilhas" title={t('islands')}>
              <ul className="flex flex-col gap-3">
                {summary.data.regions.map((r) => (
                  <li key={r.slug} className="flex flex-col gap-1">
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <Link
                        href={islandPath(r.slug)}
                        className="inline-flex min-h-11 items-center text-body font-semibold text-link hover:underline"
                      >
                        {r.name}
                      </Link>
                      <span className="text-body-sm text-fg-muted">
                        {t('chaptersCount', { count: r.chapters })}
                      </span>
                    </p>
                    {r.municipalities.length > 1 && (
                      <ul
                        aria-label={t('municipalities')}
                        className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm"
                      >
                        {r.municipalities.map((m) => (
                          <li key={m.slug}>
                            <Link
                              href={municipalityPath(r.slug, m.slug)}
                              className="inline-flex min-h-6 items-center text-fg hover:underline"
                            >
                              {m.name}
                            </Link>
                            {m.chapters > 0 && (
                              <span className="text-fg-muted">
                                {' '}
                                · {t('chaptersCount', { count: m.chapters })}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <Section id="diaspora" title={t('diaspora.title')}>
            <Card className="flex flex-col items-start gap-3 p-5">
              <p className="text-body text-fg">{t('diaspora.intro')}</p>
              <p className="text-body-sm text-fg-muted">
                {t('diaspora.count', {
                  count: summary.data.diaspora.communities,
                  countries: summary.data.diaspora.countries.length,
                })}
              </p>
              <Link
                href={DIASPORA_PATH}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <Globe2 aria-hidden />
                {t('diaspora.see')}
              </Link>
            </Card>
          </Section>
        </>
      )}
    </PageShell>
  );
}
