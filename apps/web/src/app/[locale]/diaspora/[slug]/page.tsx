import { shareUrl } from '@republica/deep-links';
import { ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ShareButton } from '@/components/content/share-button';
import { countryName, DemoNote, TeamAndContact } from '@/components/territory/units';
import { ClientMessages } from '@/i18n/client-messages';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';
import { loadCommunity } from '@/lib/territory/data';
import { communityPath, DIASPORA_PATH, TERRITORY_PATH } from '@/lib/territory/paths';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/diaspora/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'territory.diaspora' });
  const c = await loadCommunity(locale, slug);
  if (!c || c === 'error') return { title: t('community') };
  return {
    title: c.name,
    ...(c.description && { description: c.description }),
    alternates: pageAlternates(communityPath(slug), locale, { translations: false }),
  };
}

/**
 * Uma comunidade da diáspora (entrega 3.3b): o país, o que faz, as funções da equipa sem
 * nomes e o email da comunidade. Público e em cache. Só com a flag `territory`.
 */
export default async function CommunityPage({ params }: PageProps<'/[locale]/diaspora/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'territory')) notFound();
  const c = await loadCommunity(locale, slug);
  if (!c) notFound();
  const t = await getTranslations('territory');
  const crumbs = [
    { label: t('title'), href: TERRITORY_PATH },
    { label: t('diaspora.title'), href: DIASPORA_PATH },
  ];

  if (c === 'error') {
    return (
      <PageShell>
        <PageHeader
          title={t('diaspora.community')}
          crumbs={[...crumbs, { label: t('diaspora.community') }]}
        />
        <ErrorState message={t('diaspora.error')} />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader title={c.name} crumbs={[...crumbs, { label: c.name }]}>
        <p className="text-body-sm font-semibold text-fg-muted">
          {t('diaspora.community')} · {countryName(c.country, locale)}
        </p>
        {c.description && <p className="max-w-3xl text-body text-fg">{c.description}</p>}
        {c.isDemo && <DemoNote>{t('diaspora.demo')}</DemoNote>}
        <ClientMessages namespaces={['share']}>
          <ShareButton
            url={shareUrl(config.siteUrl, { kind: 'community', slug: c.slug })}
            title={c.name}
          />
        </ClientMessages>
      </PageHeader>

      <TeamAndContact functions={c.functions} email={c.email} noContact={t('diaspora.noContact')} />
    </PageShell>
  );
}
