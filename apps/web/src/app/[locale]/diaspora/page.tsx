import { EmptyState, ErrorState } from '@republica/ui';
import type { Community } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { CommunityList, countryName, Section } from '@/components/territory/units';
import { load, serverApi } from '@/lib/api';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';
import { DIASPORA_PATH, TERRITORY_PATH } from '@/lib/territory/paths';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/diaspora'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'territory.diaspora' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(DIASPORA_PATH, locale),
  };
}

/**
 * Diáspora (entrega 3.3b): as comunidades publicadas, agrupadas por país (nome do país
 * na língua de quem lê). Público e em cache. Só com a flag `territory`.
 */
export default async function DiasporaPage({ params }: PageProps<'/[locale]/diaspora'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'territory')) notFound();
  const t = await getTranslations('territory');
  const communities = await load(() => serverApi(locale).communities.list());

  const byCountry = new Map<string, Community[]>();
  if (communities.ok) {
    for (const c of communities.data.data) {
      byCountry.set(c.country, [...(byCountry.get(c.country) ?? []), c]);
    }
  }
  const countries = [...byCountry.keys()]
    .map((code) => ({ code, name: countryName(code, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));

  return (
    <PageShell>
      <PageHeader
        title={t('diaspora.title')}
        intro={t('diaspora.intro')}
        crumbs={[{ label: t('title'), href: TERRITORY_PATH }, { label: t('diaspora.title') }]}
      >
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('diaspora.privacy')}</p>
      </PageHeader>

      {!communities.ok ? (
        <ErrorState message={t('diaspora.error')} />
      ) : countries.length === 0 ? (
        <EmptyState message={t('diaspora.empty')} />
      ) : (
        <>
          <nav aria-label={t('diaspora.countries')}>
            <ul className="flex flex-wrap gap-2">
              {countries.map((c) => (
                <li key={c.code}>
                  <a
                    href={`#pais-${c.code.toLowerCase()}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-body-sm font-semibold text-fg hover:bg-fg/5"
                  >
                    {c.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          {countries.map((c) => (
            <Section key={c.code} id={`pais-${c.code.toLowerCase()}`} title={c.name}>
              <CommunityList
                communities={byCountry.get(c.code) ?? []}
                label={c.name}
                locale={locale}
              />
            </Section>
          ))}
        </>
      )}
    </PageShell>
  );
}
