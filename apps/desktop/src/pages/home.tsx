import { formatNumber } from '@republica/localization/format';
import { EmptyState, LoadingState } from '@republica/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useLocale, useTranslations } from 'use-intl';
import { DemoBanner, LoadError, ProposalMeta } from '@/components/content';
import { useApi } from '@/lib/api';

/** Início: hero, propostas recentes e números reais da plataforma (como a web). */
export function HomePage() {
  const t = useTranslations();
  const api = useApi();
  const locale = useLocale();
  const proposals = useQuery({
    queryKey: ['proposals', 'latest', locale],
    queryFn: async () => (await api.proposals.list({ limit: 5 })).data,
  });
  const stats = useQuery({ queryKey: ['stats', locale], queryFn: () => api.stats() });

  return (
    <div className="flex flex-col">
      <section aria-labelledby="hero-titulo" className="bg-sidebar px-10 py-12">
        <h1
          id="hero-titulo"
          className="max-w-2xl font-editorial text-h1 leading-[1.05] font-semibold text-sidebar-fg"
        >
          {t('home.hero.title')}
        </h1>
        <p className="mt-3 text-body-lg text-sidebar-fg-muted">{t('home.hero.subtitle')}</p>
      </section>
      <DemoBanner />

      <div className="grid gap-6 p-8 xl:grid-cols-3">
        <section
          aria-labelledby="propostas-titulo"
          className="rounded-xl bg-card p-6 shadow-sm xl:col-span-2"
        >
          <div className="flex items-center justify-between">
            <h2 id="propostas-titulo" className="font-heading text-h5 text-fg">
              {t('home.proposals.title')}
            </h2>
            <Link to="/propostas" className="text-body-sm font-semibold text-link underline">
              {t('home.proposals.seeAll')}
            </Link>
          </div>
          {proposals.isPending ? (
            <LoadingState label={t('states.loading')} />
          ) : proposals.isError ? (
            <LoadError error={proposals.error} onRetry={() => void proposals.refetch()} />
          ) : proposals.data.length === 0 ? (
            <EmptyState message={t('states.empty')} />
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {proposals.data.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                  <Link
                    to="/propostas/$slug"
                    params={{ slug: p.slug }}
                    className="font-heading text-h6 text-fg hover:underline"
                  >
                    {p.title}
                  </Link>
                  <p className="line-clamp-2 text-body-sm text-fg-muted">{p.summary}</p>
                  <ProposalMeta proposal={p} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Números reais: se a API falhar, a secção não aparece (nunca números inventados). */}
        {stats.data && (
          <section
            aria-labelledby="estatisticas-titulo"
            className="rounded-xl bg-card p-6 shadow-sm"
          >
            <h2 id="estatisticas-titulo" className="font-heading text-h6 text-fg">
              {t('home.stats.title')}
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-4">
              {[
                {
                  value: stats.data.proposals,
                  label: t('home.stats.proposals', { count: stats.data.proposals }),
                },
                {
                  value: stats.data.documents,
                  label: t('home.stats.documents', { count: stats.data.documents }),
                },
                { value: stats.data.news, label: t('home.stats.news', { count: stats.data.news }) },
                { value: stats.data.municipalities, label: t('home.stats.municipalities') },
              ].map(({ value, label }) => (
                <li key={label} className="flex flex-col">
                  <span className="font-heading text-h5 text-fg">
                    {formatNumber(value, locale)}
                  </span>
                  <span className="text-caption text-fg-muted">{label}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
