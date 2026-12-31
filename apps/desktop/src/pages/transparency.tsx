import { financeCsvUrl, financeReportUrl } from '@republica/api-client';
import { FIRST_ORGANIZATION_SLUG } from '@republica/deep-links';
import { formatAmount, formatDate } from '@republica/localization/format';
import { BarList, Button, EmptyState, LoadingState } from '@republica/ui';
import {
  FINANCE_DONOR_KEYS,
  FINANCE_KINDS,
  summaryDonors,
  type FinanceEntry,
} from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useFlag, useFlags } from '@/lib/flags';

/** Transparência no computador (entrega 3.2d): o resumo do ano, como no site. */
const KEY = ['transparency'] as const;

function Gate({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const flags = useFlags();
  const enabled = useFlag('transparency');
  if (flags.isPending) return <LoadingState label={t('states.loading')} className="m-8" />;
  if (!enabled) return <EmptyState message={t('transparency.empty')} className="m-8" />;
  return <>{children}</>;
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="font-heading text-h5 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Quem: organização com nome; doadores e pessoas singulares nunca. */
function useWho() {
  const t = useTranslations('transparency.counterparty');
  return (e: FinanceEntry) =>
    e.kind === 'donation'
      ? t(FINANCE_DONOR_KEYS[e.counterparty.kind ?? 'person'])
      : e.counterparty.kind === 'organization'
        ? (e.counterparty.name ?? t('organization'))
        : e.counterparty.kind === 'person'
          ? t('person')
          : t('none');
}

/** Rota /transparencia (3.2d). Só com a flag `transparency`. */
export function TransparencyPage() {
  const t = useTranslations('transparency');
  const api = useApi();
  const locale = useLocale();
  const who = useWho();
  const summary = useQuery({
    queryKey: [...KEY, 'summary', locale],
    // As contas do Movimento Libertário (as apps passam a ser por organização na 3B.10).
    queryFn: () => api.finance.summary({ organization: FIRST_ORGANIZATION_SLUG }),
  });
  const year = summary.data?.year;
  const latest = useQuery({
    queryKey: [...KEY, 'latest', year],
    queryFn: async () =>
      (await api.finance.list({ organization: FIRST_ORGANIZATION_SLUG, year, limit: 10 })).data,
    enabled: year !== undefined,
  });
  const amount = (v: string) => formatAmount(v, locale);

  return (
    <Gate>
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('intro')}</p>
          <p className="text-body-sm text-fg-muted">{t('privacy')}</p>
        </div>
        {summary.isPending ? (
          <LoadingState label={t('title')} />
        ) : summary.isError ? (
          <LoadError error={summary.error} onRetry={() => void summary.refetch()} />
        ) : summary.data.years.length === 0 ? (
          <EmptyState message={t('empty')} />
        ) : (
          <>
            <Section id="totais" title={t('totals', { year: summary.data.year })}>
              <ul className="grid gap-4 lg:grid-cols-4">
                {FINANCE_KINDS.map((k) => (
                  <li key={k} className="flex flex-col gap-1 rounded-xl bg-card p-5 shadow-sm">
                    <p className="text-body-sm text-fg-muted">{t(`kinds.${k}`)}</p>
                    <p className="font-heading text-h5 font-semibold text-fg">
                      {amount(summary.data.totals[k])}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
            <div className="grid gap-8 lg:grid-cols-2">
              {(['revenue', 'expense'] as const).map((k) => (
                <Section
                  key={k}
                  id={`categorias-${k}`}
                  title={t('byCategory', { kind: t(`kinds.${k}`) })}
                >
                  <BarList
                    label={t('byCategory', { kind: t(`kinds.${k}`) })}
                    items={summary.data.byCategory
                      .filter((c) => c.kind === k)
                      .map((c) => ({
                        key: c.category,
                        label: t(`categories.${c.category}`),
                        value: Number(c.total),
                        display: amount(c.total),
                      }))}
                  />
                </Section>
              ))}
            </div>
            <div className="grid gap-8 lg:grid-cols-2">
              <Section id="doacoes" title={t('donations')}>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {summaryDonors(summary.data).map((k) => (
                    <li key={k} className="flex flex-col gap-1 rounded-xl bg-card p-5 shadow-sm">
                      <p className="text-body-sm text-fg-muted">
                        {t(`counterparty.${FINANCE_DONOR_KEYS[k]}`)}
                      </p>
                      <p className="font-heading text-h6 font-semibold text-fg">
                        {amount(summary.data.donations[k].total)}
                      </p>
                      <p className="text-caption text-fg-muted">
                        {t('donationsCount', { count: summary.data.donations[k].count })}
                      </p>
                    </li>
                  ))}
                </ul>
              </Section>
              <Section id="fornecedores" title={t('suppliers')}>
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
              </Section>
            </div>
            <Section id="recentes" title={t('latest')}>
              {latest.data && (
                <ul
                  aria-label={t('latest')}
                  className="divide-y divide-line rounded-xl bg-card shadow-sm"
                >
                  {latest.data.map((e) => (
                    <li key={e.id} className="flex flex-wrap justify-between gap-4 p-4">
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <p className="text-caption text-fg-muted">
                          {formatDate(`${e.date}T12:00:00Z`, locale)} · {t(`kind.${e.kind}`)}
                        </p>
                        <p
                          className={
                            e.status === 'voided'
                              ? 'text-body text-fg-muted line-through'
                              : 'text-body text-fg'
                          }
                        >
                          {e.description}
                        </p>
                        <p className="text-body-sm text-fg-muted">
                          {t('who')}: {who(e)}
                        </p>
                        {e.status === 'voided' && (
                          <p className="text-body-sm text-negative">
                            {t('voidedReason', { reason: e.voidReason ?? '' })}
                          </p>
                        )}
                      </div>
                      <p className="text-body font-semibold text-fg tabular-nums">
                        {amount(e.amount)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  className="gap-2"
                  onClick={() =>
                    void openExternal(
                      financeCsvUrl(config.apiUrl, summary.data.year, FIRST_ORGANIZATION_SLUG),
                    )
                  }
                >
                  <Download aria-hidden className="size-4" />
                  {t('csv', { year: summary.data.year })}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="gap-2"
                  onClick={() =>
                    void openExternal(
                      financeReportUrl(
                        config.apiUrl,
                        summary.data.year,
                        locale,
                        FIRST_ORGANIZATION_SLUG,
                      ),
                    )
                  }
                >
                  <FileText aria-hidden className="size-4" />
                  {t('pdf', { year: summary.data.year })}
                </Button>
              </div>
            </Section>
          </>
        )}
      </div>
    </Gate>
  );
}
