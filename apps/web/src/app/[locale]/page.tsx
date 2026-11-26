import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Hero } from '@/components/home/hero';
import { LatestNews } from '@/components/home/news';
import { Principles } from '@/components/home/principles';
import { FeaturedProposal, LatestProposals } from '@/components/home/proposals';
import { Stats } from '@/components/home/stats';
import { AgendaTeaser, ComingSoonTeasers, VisionTeaser } from '@/components/home/teasers';
import { load, serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { jsonLd } from '@/lib/json-ld';

/** Página regenerada no máximo a cada 60 s (ISR): rápida e sempre atual. */
export const revalidate = 60;

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const api = serverApi(locale);
  const t = await getTranslations();

  const flags = await getPublicFlags();
  const [proposals, news, stats, events] = await Promise.all([
    load(async () => (await api.proposals.list({ limit: 4 })).data),
    load(async () => (await api.posts.list({ type: 'news', limit: 4 })).data),
    load(() => api.stats()),
    // Agenda (2.9): os próximos eventos, só com a flag `events`.
    isFlagOn(flags, 'events')
      ? load(async () => (await api.events.list({ limit: 3 })).data)
      : Promise.resolve(null),
  ]);

  const featured = proposals.ok ? (proposals.data[0] ?? null) : null;
  const rest: typeof proposals = proposals.ok
    ? { ok: true, data: proposals.data.slice(1) }
    : proposals;

  const organization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: t('meta.siteName'),
    url: config.siteUrl,
    logo: `${config.siteUrl}/images/republica-symbol.svg`,
    slogan: t('meta.tagline'),
  };

  return (
    <>
      <script
        type="application/ld+json"
        // JSON gerado por nós, sem dados do utilizador.
        dangerouslySetInnerHTML={{ __html: jsonLd(organization) }}
      />
      <Hero />
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 desktop:px-8">
        <Principles />
        <div className="grid gap-6 desktop:grid-cols-3">
          <div className="flex flex-col gap-6 desktop:col-span-2">
            <FeaturedProposal proposal={featured} />
            <Stats result={stats} />
            <LatestProposals result={rest} />
          </div>
          <div className="flex flex-col gap-6">
            <LatestNews result={news} />
            <AgendaTeaser events={events} />
            <VisionTeaser />
          </div>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <ComingSoonTeasers agoraOpen={isFlagOn(flags, 'agora')} />
        </div>
      </div>
    </>
  );
}
