import { financeCsvUrl, financeReportUrl } from '@republica/api-client';
import { formatAmount } from '@republica/localization/format';
import { BarList, buttonVariants, Card, cn, EmptyState, ErrorState } from '@republica/ui';
import { FINANCE_KINDS, type FinanceKind, type FinanceSummary } from '@republica/validation';
import { Download, FileText } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { EntryList } from '@/components/transparency/entries';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath } from '@republica/deep-links';

const PATH = sectionPath('transparency');

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/transparencia'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'transparency' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="font-heading text-h4 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

const hasMoney = (s: FinanceSummary) =>
  FINANCE_KINDS.some((k) => Number(s.totals[k]) > 0) ||
  s.donations.person.count + s.donations.organization.count > 0;

/**
 * Transparência (entrega 3.2b): o resumo de um ano (totais, por categoria, doações por
 * tipo de doador, organizações que mais receberam, mês a mês), as entradas mais recentes,
 * os relatórios e auditorias publicados e o CSV. Público e em cache. Só com a flag
 * `transparency`.
 */
export default async function TransparencyPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/transparencia'>) {
  const { locale, slug: org } = await params;
  await requireSection(locale, org, 'transparency');
  setRequestLocale(locale);
  // Ler o endereço antes da flag: assim a página é sempre dinâmica. Se a flag viesse primeiro
  // e a API falhasse durante a build, o 404 ficava guardado como página estática.
  const query = await searchParams;
  if (!isFlagOn(await getPublicFlags(), 'transparency')) notFound();
  const t = await getTranslations('transparency');
  const requested = Number(searchParam(query, 'ano'));
  const api = serverApi(locale);
  const summary = await load(() =>
    api.finance.summary(Number.isInteger(requested) && requested > 1999 ? requested : undefined),
  );
  const year = summary.ok ? summary.data.year : new Date().getUTCFullYear();
  const [latest, reports] = await Promise.all([
    load(() => api.finance.list({ year, limit: 5 })),
    load(() => api.documents.list({ category: 'transparency', organization: org, limit: 10 })),
  ]);
  const amount = (v: string) => formatAmount(v, locale);
  // Na tabela, a moeda vai no cabeçalho: as células cabem no telemóvel.
  const twoDecimals = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const number = (v: string) => twoDecimals.format(Number(v));
  const monthName = (m: string) =>
    new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(year, Number(m) - 1, 1)),
    );

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
      </PageHeader>

      {!summary.ok ? (
        <ErrorState message={t('error')} />
      ) : summary.data.years.length === 0 ? (
        <EmptyState message={t('empty')} />
      ) : (
        <>
          <nav aria-label={t('years')}>
            <ul className="flex flex-wrap gap-2">
              {summary.data.years.map((y) => (
                <li key={y}>
                  <Link
                    href={`${PATH}?ano=${y}`}
                    aria-current={y === year ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      y === year
                        ? 'border-brand bg-brand text-on-brand'
                        : 'border-line text-fg hover:bg-fg/5',
                    )}
                  >
                    {y}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <Section id="totais" title={t('totals', { year })}>
            <ul className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-4">
              {FINANCE_KINDS.map((k) => (
                <li key={k}>
                  <Card className="flex h-full flex-col gap-1 p-5">
                    <p className="text-body-sm text-fg-muted">{t(`kinds.${k}`)}</p>
                    <p className="font-heading text-h4 font-semibold text-fg">
                      {amount(summary.data.totals[k])}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          </Section>

          {!hasMoney(summary.data) ? (
            <EmptyState message={t('emptyKind', { year })} />
          ) : (
            <>
              <div className="grid gap-8 desktop:grid-cols-2">
                {(['revenue', 'expense'] as const satisfies readonly FinanceKind[]).map((k) => {
                  const rows = summary.data.byCategory.filter((c) => c.kind === k);
                  return (
                    <Section
                      key={k}
                      id={`categorias-${k}`}
                      title={t('byCategory', { kind: t(`kinds.${k}`) })}
                    >
                      {rows.length === 0 ? (
                        <p className="text-body-sm text-fg-muted">{t('noEntries')}</p>
                      ) : (
                        <BarList
                          label={t('byCategory', { kind: t(`kinds.${k}`) })}
                          items={rows.map((c) => ({
                            key: c.category,
                            label: t(`categories.${c.category}`),
                            value: Number(c.total),
                            display: amount(c.total),
                          }))}
                        />
                      )}
                    </Section>
                  );
                })}
              </div>

              <div className="grid gap-8 desktop:grid-cols-2">
                <Section id="doacoes" title={t('donations')}>
                  <ul className="grid gap-4 tablet:grid-cols-2">
                    {(['person', 'organization'] as const).map((who) => (
                      <li key={who}>
                        <Card className="flex h-full flex-col gap-1 p-5">
                          <p className="text-body-sm text-fg-muted">
                            {t(
                              who === 'person'
                                ? 'counterparty.donorPerson'
                                : 'counterparty.donorOrganization',
                            )}
                          </p>
                          <p className="font-heading text-h5 font-semibold text-fg">
                            {amount(summary.data.donations[who].total)}
                          </p>
                          <p className="text-caption text-fg-muted">
                            {t('donationsCount', { count: summary.data.donations[who].count })}
                          </p>
                        </Card>
                      </li>
                    ))}
                  </ul>
                </Section>
                <Section id="fornecedores" title={t('suppliers')}>
                  {summary.data.suppliers.length === 0 ? (
                    <p className="text-body-sm text-fg-muted">{t('noEntries')}</p>
                  ) : (
                    <BarList
                      label={t('suppliers')}
                      items={summary.data.suppliers.map((s) => ({
                        key: s.name,
                        label: s.name,
                        value: Number(s.total),
                        display: amount(s.total),
                        detail: t('suppliersCount', { count: s.count }),
                      }))}
                    />
                  )}
                </Section>
              </div>

              <Section id="mes-a-mes" title={t('monthly')}>
                <div className="overflow-x-auto rounded-lg border border-line bg-card">
                  <table className="w-full text-left text-body-sm">
                    <caption className="sr-only">{t('monthlyCaption', { year })}</caption>
                    <thead>
                      <tr className="border-b border-line text-fg-muted">
                        <th scope="col" className="px-2 py-2 font-semibold tablet:px-4">
                          {t('month')}
                        </th>
                        {(['revenue', 'expense', 'donation'] as const).map((k) => (
                          <th
                            key={k}
                            scope="col"
                            className="px-2 py-2 text-right font-semibold tablet:px-4"
                          >
                            {t(`kinds.${k}`)} (CVE)
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {summary.data.months.map((m) => (
                        <tr key={m.month} className="border-b border-line last:border-0">
                          <th
                            scope="row"
                            className="px-2 py-2 font-normal text-fg capitalize tablet:px-4"
                          >
                            {monthName(m.month)}
                          </th>
                          {(['revenue', 'expense', 'donation'] as const).map((k) => (
                            <td
                              key={k}
                              className="px-2 py-2 text-right text-fg tabular-nums tablet:px-4"
                            >
                              {number(m[k])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            </>
          )}

          <Section id="recentes" title={t('latest')}>
            {!latest.ok ? (
              <ErrorState message={t('error')} />
            ) : latest.data.data.length === 0 ? (
              <EmptyState message={t('emptyKind', { year })} />
            ) : (
              <EntryList entries={latest.data.data} locale={locale} label={t('latest')} />
            )}
            <div className="flex flex-wrap gap-3">
              <Link
                href={`${PATH}/entradas?ano=${year}`}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t('allEntries')}
              </Link>
              <a
                href={financeCsvUrl(config.publicApiUrl, year)}
                download
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <Download aria-hidden />
                {t('csv', { year })}
              </a>
              <a
                href={financeReportUrl(config.publicApiUrl, year, locale)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <FileText aria-hidden />
                {t('pdf', { year })}
              </a>
            </div>
          </Section>
        </>
      )}

      <Section id="relatorios" title={t('reports')}>
        {!reports.ok ? (
          <ErrorState message={t('error')} />
        ) : reports.data.data.length === 0 ? (
          <EmptyState message={t('reportsEmpty')} />
        ) : (
          <ul className="flex flex-col gap-2">
            {reports.data.data.map((d) => (
              <li key={d.id}>
                <Link
                  href={`${sectionPath('documents', org)}/${d.slug}`}
                  className="inline-flex min-h-11 items-center gap-2 text-body font-semibold text-link hover:underline"
                >
                  <FileText aria-hidden className="size-5 shrink-0" />
                  {d.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </PageShell>
  );
}
