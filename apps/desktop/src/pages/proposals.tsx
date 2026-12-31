import { formatDate, formatMoney, formatNumber } from '@republica/localization/format';
import { slugSchema, type ProposalDetail } from '@republica/validation';
import { EmptyState, LoadingState } from '@republica/ui';
import { ApiClientError } from '@republica/api-client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, Outlet, useParams } from '@tanstack/react-router';
import { useLocale, useTranslations } from 'use-intl';
import { CopyLinkButton } from '@/components/copy-link';
import { DemoBanner, LoadError, ProposalMeta, useSectorLabel } from '@/components/content';
import { CommentsSection } from '@/components/comments';
import { EndorseButton } from '@/components/endorse';
import { useApi } from '@/lib/api';
import { openExternal } from '@/lib/external';

const PAGE = 30;

/**
 * Propostas em duas colunas (docs/desktop.md): lista à esquerda, detalhe à direita.
 * A lista carrega por páginas (cursor da API).
 */
export function ProposalsLayout() {
  const t = useTranslations();
  const api = useApi();
  const locale = useLocale();
  const query = useInfiniteQuery({
    queryKey: ['proposals', 'list', locale],
    queryFn: ({ pageParam }) =>
      api.proposals.list({ limit: PAGE, ...(pageParam && { cursor: pageParam }) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  return (
    <div className="flex h-full min-h-0">
      <section
        aria-labelledby="lista-propostas"
        className="flex w-96 shrink-0 flex-col overflow-y-auto border-r border-line bg-card"
      >
        <div className="flex flex-col gap-2 p-4">
          <h1 id="lista-propostas" className="font-heading text-h4 text-fg">
            {t('proposalsPage.title')}
          </h1>
          <p className="text-body-sm text-fg-muted">{t('proposalsPage.intro')}</p>
        </div>
        <DemoBanner />
        {query.isPending ? (
          <LoadingState label={t('states.loading')} />
        ) : query.isError ? (
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {query.data.pages
                .flatMap((page) => page.data)
                .map((p) => (
                  <li key={p.id}>
                    <Link
                      to="/propostas/$slug"
                      params={{ slug: p.slug }}
                      className="flex flex-col gap-2 px-4 py-3 hover:bg-canvas-subtle"
                      activeProps={{ 'aria-current': 'page', className: 'bg-link/10' }}
                    >
                      <span className="font-heading text-h6 text-fg">{p.title}</span>
                      <ProposalMeta proposal={p} />
                    </Link>
                  </li>
                ))}
            </ul>
            {query.data.pages[0]?.data.length === 0 && <EmptyState message={t('states.empty')} />}
            {query.hasNextPage && (
              <button
                type="button"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
                className="m-4 min-h-11 rounded-md border border-line text-body-sm font-semibold text-fg disabled:opacity-50"
              >
                {query.isFetchingNextPage ? t('states.loading') : t('pagination.more')}
              </button>
            )}
          </>
        )}
      </section>
      <div className="min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}

export function SelectProposal() {
  const t = useTranslations('desktop');
  return (
    <div className="flex h-full items-center justify-center p-8">
      <EmptyState message={t('selectProposal')} />
    </div>
  );
}

/** Detalhe da proposta. O endereço é validado antes de qualquer pedido. */
export function ProposalPage() {
  const t = useTranslations();
  const api = useApi();
  const locale = useLocale();
  const { slug } = useParams({ from: '/propostas/$slug' });
  const valid = slugSchema.safeParse(slug);
  const query = useQuery({
    queryKey: ['proposals', 'detail', slug, locale],
    queryFn: () => api.proposals.get(valid.data ?? ''),
    enabled: valid.success,
  });

  const notFound =
    !valid.success || (query.error instanceof ApiClientError && query.error.status === 404);
  if (notFound) return <EmptyState message={t('mobile.proposalNotFound')} className="m-8" />;
  if (query.isPending) return <LoadingState label={t('states.loading')} className="m-8" />;
  if (query.isError) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  return <ProposalBody proposal={query.data} />;
}

/** Só ligações web abrem (no navegador do sistema). */
const webUrl = (url: string | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);

function ProposalBody({ proposal: p }: { proposal: ProposalDetail }) {
  const t = useTranslations('proposalsPage');
  const tHome = useTranslations('home.proposals');
  const locale = useLocale();
  const sector = useSectorLabel();
  const notDefined = t('facts.notDefined');
  const sections = (['problem', 'diagnosis', 'objective', 'solution', 'beneficiaries'] as const)
    .map((key) => ({ key, text: p[key] }))
    .filter((s) => s.text.trim());
  const facts = [
    {
      label: t('facts.cost'),
      value: formatMoney(p.estimatedCost, p.currency, locale) ?? notDefined,
    },
    { label: t('facts.funding'), value: p.fundingSource ?? notDefined },
    {
      label: t('facts.timeline'),
      value: p.timelineMonths === null ? notDefined : t('months', { months: p.timelineMonths }),
    },
    { label: t('facts.scope'), value: p.municipality?.name ?? tHome('national') },
    { label: t('facts.priority'), value: t(`priority.${p.priority}`) },
  ];

  return (
    <article className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <header className="flex flex-col gap-3">
        <p className="text-caption font-semibold text-cat-1">{sector(p.sector)}</p>
        <h1 className="font-editorial text-h2 leading-tight font-semibold text-fg">{p.title}</h1>
        <p className="text-body-lg text-fg-muted">{p.summary}</p>
        <ProposalMeta proposal={p} />
        <EndorseButton proposalId={p.id} initialCount={p.supportCount} />
        <CopyLinkButton
          target={{ kind: 'proposal', slug: p.slug, organization: p.organization.slug }}
        />
      </header>
      <div className="grid gap-6 xl:grid-cols-[1fr_18rem]">
        <div className="flex flex-col gap-6">
          {sections.map((s) => (
            <section key={s.key} className="flex flex-col gap-2">
              <h2 className="font-heading text-h5 text-fg">{t(`sections.${s.key}`)}</h2>
              {s.text
                .split(/\n{2,}/)
                .filter(Boolean)
                .map((para, i) => (
                  <p key={i} className="text-body text-fg">
                    {para.trim()}
                  </p>
                ))}
            </section>
          ))}
          <CommentsSection slug={p.slug} proposalId={p.id} />
        </div>
        <aside className="flex h-fit flex-col gap-4 rounded-xl bg-card p-5 shadow-sm">
          <h2 className="font-heading text-h6 text-fg">{t('facts.title')}</h2>
          <dl className="flex flex-col gap-3">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-caption text-fg-muted">{f.label}</dt>
                <dd className="text-body-sm text-fg">{f.value}</dd>
              </div>
            ))}
          </dl>
          {p.indicators.length > 0 && (
            <div>
              <h3 className="text-caption text-fg-muted">{t('facts.indicators')}</h3>
              <ul className="mt-1 list-disc pl-5 text-body-sm text-fg">
                {p.indicators.map((i) => (
                  <li key={i.name}>
                    {i.name}
                    {i.target !== undefined &&
                      `: ${formatNumber(i.target, locale)}${i.unit ? ` ${i.unit}` : ''}`}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h3 className="text-caption text-fg-muted">{t('facts.sources')}</h3>
            {p.sources.length === 0 ? (
              <p className="text-body-sm text-fg">{t('facts.noSources')}</p>
            ) : (
              <ul className="mt-1 flex flex-col gap-1 text-body-sm">
                {p.sources.map((s) => {
                  const url = webUrl(s.url);
                  return (
                    <li key={s.title}>
                      {url ? (
                        <button
                          type="button"
                          onClick={() => void openExternal(url)}
                          className="text-left text-link underline"
                        >
                          {s.title}
                        </button>
                      ) : (
                        s.title
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <p className="text-caption text-fg-muted">
            {t('facts.version', { version: p.version })} ·{' '}
            {t('facts.updated', { date: formatDate(p.updatedAt, locale) ?? '' })}
          </p>
        </aside>
      </div>
    </article>
  );
}
