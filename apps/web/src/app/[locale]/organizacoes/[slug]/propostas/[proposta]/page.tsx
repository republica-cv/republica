import { ApiClientError } from '@republica/api-client';
import { shareUrl, webPath } from '@republica/deep-links';
import { Card, ErrorState, StatusBadge } from '@republica/ui';
import { ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { Comments } from '@/components/content/comments';
import { ConsultationOnProposal } from '@/components/consultations/on-proposal';
import { contentLabels } from '@/components/content/items';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { EndorseButton } from '@/components/content/endorse-button';
import { SaveButton } from '@/components/content/save-button';
import { ShareButton } from '@/components/content/share-button';
import { ClientMessages } from '@/i18n/client-messages';
import { redirect } from '@/i18n/navigation';
import { serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { formatDate, formatMoney, formatNumber } from '@republica/localization/format';
import { pageAlternates } from '@/lib/seo';
import { organizationCrumbs } from '@/lib/organizations/crumbs';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath } from '@republica/deep-links';

export const revalidate = 60;

/** Só ligações web (nunca javascript:, data:, etc.). */
const isWebUrl = (url: string | undefined): url is string => !!url && /^https?:\/\//i.test(url);

type Result = Awaited<ReturnType<ReturnType<typeof serverApi>['proposals']['get']>>;

/** Um só pedido por página (metadados e conteúdo). 404 da API → página 404. */
const getProposal = cache(async (locale: string, slug: string): Promise<Result | null> => {
  try {
    return await serverApi(locale).proposals.get(slug);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === 'NOT_FOUND') notFound();
    return null;
  }
});

/** A página da proposta, na organização dona dela (3B.8c). */
const pathOf = (p: { slug: string; organization: { slug: string } }) =>
  webPath({ kind: 'proposal', slug: p.slug, organization: p.organization.slug });

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/propostas/[proposta]'>): Promise<Metadata> {
  const { locale, proposta: slug } = await params;
  const proposal = await getProposal(locale, slug);
  if (!proposal) return {};
  return {
    title: proposal.title,
    description: proposal.summary,
    alternates: pageAlternates(pathOf(proposal), locale, { translations: false }),
    openGraph: { type: 'article', title: proposal.title, description: proposal.summary },
  };
}

export default async function ProposalPage({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/propostas/[proposta]'>) {
  const { locale, slug: org, proposta: slug } = await params;
  const organization = await requireSection(locale, org, 'proposals');
  setRequestLocale(locale);
  const { t, sector } = await contentLabels();
  const p = await getProposal(locale, slug);
  const crumbs = [
    ...(await organizationCrumbs(organization, org)).crumbs,
    { label: t('proposalsPage.title'), href: sectionPath('proposals', org) },
  ];

  if (!p) {
    return (
      <PageShell>
        <PageHeader title={t('proposalsPage.title')} crumbs={crumbs} />
        <ErrorState message={t('states.error')} />
      </PageShell>
    );
  }

  // Aberta pela página de outra organização (ex.: uma ligação de antes da 3B.8c): vai para a dela.
  if (p.organization.slug !== org) redirect({ href: pathOf(p), locale });

  const cost = formatMoney(p.estimatedCost, p.currency, locale);
  const updated = formatDate(p.updatedAt, locale);
  const notDefined = t('proposalsPage.facts.notDefined');
  const facts: [string, string][] = [
    [t('proposalsPage.facts.scope'), p.municipality?.name ?? t('home.proposals.national')],
    [t('proposalsPage.facts.priority'), t(`proposalsPage.priority.${p.priority}`)],
    [t('proposalsPage.facts.cost'), cost ?? notDefined],
    [t('proposalsPage.facts.funding'), p.fundingSource ?? notDefined],
    [
      t('proposalsPage.facts.timeline'),
      p.timelineMonths === null
        ? notDefined
        : t('proposalsPage.months', { months: p.timelineMonths }),
    ],
    [t('proposalsPage.facts.author'), p.author.displayName ?? t('meta.siteName')],
  ];
  const sections = (['problem', 'diagnosis', 'objective', 'solution', 'beneficiaries'] as const)
    .map((key) => [key, p[key]] as const)
    .filter(([, text]) => text.trim().length > 0);

  return (
    <PageShell>
      <PageHeader title={p.title} intro={p.summary} crumbs={[...crumbs, { label: p.title }]}>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-caption text-fg-muted">
          <StatusBadge status={p.status} label={t(`proposals.status.${p.status}`)} />
          <span className="font-semibold text-cat-1">{sector(p.sector)}</span>
          <span>{t('proposalsPage.facts.version', { version: p.version })}</span>
          {updated && (
            <time dateTime={p.updatedAt}>
              {t('proposalsPage.facts.updated', { date: updated })}
            </time>
          )}
        </p>
        <ClientMessages namespaces={['saved', 'endorsements', 'share']}>
          <div className="flex flex-wrap items-start gap-3">
            <EndorseButton proposalId={p.id} initialCount={p.supportCount} />
            <SaveButton targetType="proposal" targetId={p.id} />
            <ShareButton
              url={shareUrl(config.siteUrl, {
                kind: 'proposal',
                slug: p.slug,
                organization: p.organization.slug,
              })}
              title={p.title}
            />
          </div>
        </ClientMessages>
      </PageHeader>

      <div className="grid gap-6 desktop:grid-cols-3">
        <article className="flex flex-col gap-6 desktop:col-span-2">
          {sections.map(([key, text]) => (
            <section key={key} aria-labelledby={`sec-${key}`} className="flex flex-col gap-2">
              <h2 id={`sec-${key}`} className="font-heading text-h4 text-fg">
                {t(`proposalsPage.sections.${key}`)}
              </h2>
              <p className="whitespace-pre-line text-body text-fg">{text}</p>
            </section>
          ))}
          {/* Consulta sobre a proposta (2.7): só com a flag. */}
          {isFlagOn(await getPublicFlags(), 'consultations') && (
            <ConsultationOnProposal proposalId={p.id} locale={locale} />
          )}
          {/* Comentários (2.4): só com a flag (fora de produção até haver regras). */}
          {isFlagOn(await getPublicFlags(), 'comments') && (
            <ClientMessages namespaces={['comments']}>
              <Comments slug={p.slug} proposalId={p.id} />
            </ClientMessages>
          )}
        </article>

        <aside className="flex flex-col gap-6">
          <Card className="p-5">
            <section aria-labelledby="sec-facts" className="flex flex-col gap-3">
              <h2 id="sec-facts" className="font-heading text-h5 text-fg">
                {t('proposalsPage.facts.title')}
              </h2>
              <dl className="flex flex-col gap-3">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex flex-col gap-0.5">
                    <dt className="text-caption text-fg-muted">{label}</dt>
                    <dd className="text-body-sm font-semibold text-fg">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </Card>

          {p.indicators.length > 0 && (
            <Card className="p-5">
              <section aria-labelledby="sec-indicators" className="flex flex-col gap-3">
                <h2 id="sec-indicators" className="font-heading text-h5 text-fg">
                  {t('proposalsPage.facts.indicators')}
                </h2>
                <ul className="flex flex-col gap-2 text-body-sm text-fg">
                  {p.indicators.map((indicator) => (
                    <li key={indicator.name}>
                      {indicator.name}
                      {indicator.target !== undefined && (
                        <span className="font-semibold">
                          {': '}
                          {formatNumber(indicator.target, locale)}
                          {indicator.unit ? ` ${indicator.unit}` : ''}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </Card>
          )}

          <Card className="p-5">
            <section aria-labelledby="sec-sources" className="flex flex-col gap-3">
              <h2 id="sec-sources" className="font-heading text-h5 text-fg">
                {t('proposalsPage.facts.sources')}
              </h2>
              {p.sources.length === 0 ? (
                <p className="text-body-sm text-fg-muted">{t('proposalsPage.facts.noSources')}</p>
              ) : (
                <ul className="flex flex-col gap-2 text-body-sm">
                  {p.sources.map((source) => (
                    <li key={`${source.title}-${source.url ?? ''}`}>
                      {isWebUrl(source.url) ? (
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-link underline underline-offset-2"
                        >
                          {source.title}
                          <ExternalLink aria-hidden className="size-3.5" />
                        </a>
                      ) : (
                        <span className="text-fg">{source.title}</span>
                      )}
                      {source.publishedAt && (
                        <span className="text-fg-muted"> ({source.publishedAt})</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </Card>
        </aside>
      </div>
    </PageShell>
  );
}
