import type { ProposalSummary } from '@republica/validation';
import { Button, EmptyState, ErrorState, StatusBadge } from '@republica/ui';
import { ArrowRight, MapPin } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { Loaded } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { SectionCard } from './section-card';

async function getLabels() {
  const t = await getTranslations();
  const locale = await getLocale();
  const sector = (s: string) =>
    t.has(`proposals.sector.${s}`) ? t(`proposals.sector.${s}`) : t('proposals.sector.other');
  return { t, locale, sector };
}

/** Proposta em destaque (cartão grande da maqueta). */
export async function FeaturedProposal({ proposal }: { proposal: ProposalSummary | null }) {
  if (!proposal) return null;
  const { t, sector } = await getLabels();
  return (
    <article className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#0B1B33] via-[#13294A] to-[#1261A0] p-6 text-white shadow-md desktop:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-brand px-3 py-1 text-caption text-on-brand">
          {t('home.proposals.featured')}
        </span>
        <span className="rounded-full bg-white/15 px-3 py-1 text-caption">
          {sector(proposal.sector)}
        </span>
      </div>
      <h3 className="mt-4 max-w-xl font-editorial text-h3 leading-tight">{proposal.title}</h3>
      <p className="mt-3 max-w-xl text-body-sm text-white/85">{proposal.summary}</p>
      <Button asChild className="mt-6">
        <Link href={`/propostas/${proposal.slug}`}>
          {t('home.proposals.seeProposal')}
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </article>
  );
}

/** Lista de propostas recentes com estado, setor, custo e prazo. */
export async function LatestProposals({ result }: { result: Loaded<ProposalSummary[]> }) {
  const { t, locale, sector } = await getLabels();
  return (
    <SectionCard
      id="propostas-titulo"
      title={t('home.proposals.title')}
      seeAll={{ href: '/propostas', label: t('home.proposals.seeAll') }}
    >
      {!result.ok ? (
        <ErrorState message={t('states.error')} />
      ) : result.data.length === 0 ? (
        <EmptyState message={t('states.empty')} />
      ) : (
        <ul className="divide-y divide-line">
          {result.data.map((p) => {
            const cost = formatMoney(p.estimatedCost, p.currency, locale);
            return (
              <li key={p.id} className="py-4 first:pt-0 last:pb-0">
                <article className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-heading text-h6 text-fg">
                      <Link href={`/propostas/${p.slug}`} className="hover:underline">
                        {p.title}
                      </Link>
                    </h3>
                    <StatusBadge status={p.status} label={t(`proposals.status.${p.status}`)} />
                  </div>
                  <p className="line-clamp-2 text-body-sm text-fg-muted">{p.summary}</p>
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-muted">
                    <span className="font-semibold text-cat-1">{sector(p.sector)}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin aria-hidden className="size-3.5" />
                      {p.municipality?.name ?? t('home.proposals.national')}
                    </span>
                    {cost && <span>{t('home.proposals.cost', { cost })}</span>}
                    {p.timelineMonths !== null && (
                      <span>{t('home.proposals.deadline', { months: p.timelineMonths })}</span>
                    )}
                  </p>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
