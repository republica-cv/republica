import type { ProposalSummary } from '@republica/validation';
import { Button, EmptyState, ErrorState } from '@republica/ui';
import { ArrowRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { Loaded } from '@/lib/api';
import { contentLabels, ProposalItem } from '@/components/content/items';
import { SectionCard } from './section-card';

/** Proposta em destaque (cartão grande da maqueta). */
export async function FeaturedProposal({ proposal }: { proposal: ProposalSummary | null }) {
  if (!proposal) return null;
  const { t, sector } = await contentLabels();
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
  const t = await getTranslations();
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
          {result.data.map((p) => (
            <li key={p.id} className="py-4 first:pt-0 last:pb-0">
              <ProposalItem proposal={p} />
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
