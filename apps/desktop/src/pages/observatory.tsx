import { ApiClientError, indicatorCsvUrl, indicatorReportUrl } from '@republica/api-client';
import {
  formatDate,
  formatIndicatorValue,
  formatPeriod,
  indicatorChange,
} from '@republica/localization/format';
import { Button, EmptyState, indicatorChart, LineChart, LoadingState } from '@republica/ui';
import {
  INDICATOR_THEMES,
  slugSchema,
  type Indicator,
  type IndicatorSummary,
  type IndicatorTheme,
} from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Download,
  ExternalLink,
  FileText,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { CopyLinkButton } from '@/components/copy-link';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useFlag, useFlags } from '@/lib/flags';

/** Observatório no computador (entrega 3.1d): `/dados` e `/dados/<slug>`, como no site. */
const KEY = ['observatory'] as const;

function ObservatoryGate({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const flags = useFlags();
  const enabled = useFlag('observatory');
  if (flags.isPending) return <LoadingState label={t('states.loading')} className="m-8" />;
  if (!enabled) return <EmptyState message={t('observatory.empty')} className="m-8" />;
  return <>{children}</>;
}

type Shape = Pick<IndicatorSummary, 'frequency' | 'decimals' | 'unit'>;

function useFormat() {
  const t = useTranslations('observatory');
  const locale = useLocale();
  const quarter = (style: 'long' | 'short') => (q: number, year: number) =>
    t(`quarter.${style}`, { quarter: q, year });
  return {
    locale,
    quarter: (style: 'long' | 'short', q: number, year: number) => quarter(style)(q, year),
    period: (i: Shape, period: string) =>
      formatPeriod(period, i.frequency, locale, { style: 'long', quarter: quarter('long') }),
    value: (i: Shape, value: number) => formatIndicatorValue(value, i.decimals, i.unit, locale),
    change: (i: IndicatorSummary) =>
      indicatorChange(i, locale, { pp: t('pp'), quarter: quarter('long') }),
  };
}

const ICON = { up: ArrowUpRight, down: ArrowDownRight, same: ArrowRight } as const;

/** Variação face ao período anterior, em texto neutro (a cor não julga). */
function Change({ i }: { i: IndicatorSummary }) {
  const t = useTranslations('observatory');
  const c = useFormat().change(i);
  if (!c) return null;
  const Icon = ICON[c.direction];
  return (
    <p className="inline-flex items-center gap-1 text-body-sm text-fg-muted">
      <Icon aria-hidden className="size-4 shrink-0" />
      {t('change', { direction: c.direction, amount: c.amount, period: c.period })}
    </p>
  );
}

function IndicatorCard({ i }: { i: IndicatorSummary }) {
  const t = useTranslations('observatory');
  const f = useFormat();
  return (
    <article
      aria-labelledby={`indicador-${i.id}`}
      className="flex h-full flex-col gap-3 rounded-xl bg-card p-5 shadow-sm"
    >
      <h3 id={`indicador-${i.id}`} className="font-heading text-h6 text-fg">
        <Link to="/dados/$slug" params={{ slug: i.slug }} className="hover:underline">
          {i.title}
        </Link>
      </h3>
      {i.latest && (
        <div className="flex flex-col gap-1">
          <p className="font-heading text-h3 font-semibold text-fg">{f.value(i, i.latest.value)}</p>
          <p className="text-caption text-fg-muted">
            {t('latest', { period: f.period(i, i.latest.period) })}
          </p>
        </div>
      )}
      <Change i={i} />
      <p className="mt-auto text-caption text-fg-muted">
        {t('source')}: {i.source.name}
      </p>
    </article>
  );
}

/** Rota /dados (3.1d): indicadores por tema. Só com a flag `observatory`. */
export function ObservatoryPage() {
  const t = useTranslations('observatory');
  const api = useApi();
  const locale = useLocale();
  const list = useQuery({
    queryKey: [...KEY, 'list', locale],
    queryFn: async () => (await api.indicators.list()).data,
  });
  const byTheme = new Map<IndicatorTheme, IndicatorSummary[]>();
  for (const i of list.data ?? []) byTheme.set(i.theme, [...(byTheme.get(i.theme) ?? []), i]);

  return (
    <ObservatoryGate>
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('intro')}</p>
        </div>
        {list.isPending ? (
          <LoadingState label={t('title')} />
        ) : list.isError ? (
          <LoadError error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <EmptyState message={t('empty')} />
        ) : (
          INDICATOR_THEMES.filter((th) => byTheme.has(th)).map((th) => (
            <section key={th} aria-labelledby={`tema-${th}`} className="flex flex-col gap-3">
              <h2 id={`tema-${th}`} className="font-heading text-h5 text-fg">
                {t(`themes.${th}`)}
              </h2>
              <ul className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                {(byTheme.get(th) ?? []).map((i) => (
                  <li key={i.id}>
                    <IndicatorCard i={i} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </ObservatoryGate>
  );
}

function IndicatorView({ i }: { i: Indicator }) {
  const t = useTranslations('observatory');
  const f = useFormat();
  const { points, ticks } = indicatorChart(i, f.locale, f.quarter);
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <div className="flex flex-col gap-2">
        <p className="text-caption font-semibold text-fg-muted">
          {t(`themes.${i.theme}`)} · {t(`frequency.${i.frequency}`)}
        </p>
        <h1 className="font-editorial text-h2 text-fg">{i.title}</h1>
        {i.description && <p className="text-body text-fg-muted">{i.description}</p>}
        {i.isDemo && (
          <p className="self-start rounded-md bg-caution/10 px-3 py-2 text-body-sm text-caution">
            {t('demo')}
          </p>
        )}
        <CopyLinkButton target={{ kind: 'indicator', slug: i.slug }} />
      </div>

      {i.latest && (
        <div className="flex flex-col gap-2 rounded-xl bg-card p-6 shadow-sm">
          <p className="font-heading text-[3rem] leading-none font-semibold text-fg">
            {f.value(i, i.latest.value)}
          </p>
          <p className="text-body-sm text-fg-muted">
            {t('latest', { period: f.period(i, i.latest.period) })}
          </p>
          <Change i={i} />
        </div>
      )}

      {first && last && (
        <section aria-labelledby="historico" className="flex flex-col gap-3">
          <h2 id="historico" className="font-heading text-h5 text-fg">
            {t('history')}
          </h2>
          <div className="rounded-xl bg-card p-4 shadow-sm">
            <LineChart
              points={points}
              ticks={ticks}
              label={t('chart', {
                title: i.title,
                count: points.length,
                from: first.label,
                to: last.label,
              })}
            />
          </div>
          <table className="w-full text-left text-body-sm">
            <caption className="sr-only">{t('table.caption', { title: i.title })}</caption>
            <thead>
              <tr className="border-b border-line text-fg-muted">
                <th scope="col" className="py-2 pr-4 font-semibold">
                  {t('table.period')}
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-semibold">
                  {t('table.value')}
                </th>
                <th scope="col" className="py-2 font-semibold">
                  {t('table.note')}
                </th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.key} className="border-b border-line last:border-0">
                  <th scope="row" className="py-2 pr-4 font-normal text-fg">
                    {p.label}
                  </th>
                  <td className="py-2 pr-4 text-right text-fg tabular-nums">{p.display}</td>
                  <td className="py-2 text-fg-muted">{p.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              size="sm"
              className="gap-2"
              onClick={() => void openExternal(indicatorCsvUrl(config.apiUrl, i.slug))}
            >
              <Download aria-hidden className="size-4" />
              {t('csv')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="gap-2"
              onClick={() => void openExternal(indicatorReportUrl(config.apiUrl, i.slug, f.locale))}
            >
              <FileText aria-hidden className="size-4" />
              {t('pdf')}
            </Button>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="fonte" className="flex flex-col gap-2">
          <h2 id="fonte" className="font-heading text-h5 text-fg">
            {t('source')}
          </h2>
          <button
            type="button"
            onClick={() => void openExternal(i.source.url)}
            className="inline-flex min-h-11 items-center gap-1 self-start text-left text-link underline underline-offset-2"
          >
            {t('sourceLink', { name: i.source.name })}
            <ExternalLink aria-hidden className="size-4 shrink-0" />
          </button>
          <p className="text-body-sm text-fg-muted">
            {t('updated', { date: formatDate(i.updatedAt, f.locale) ?? '' })}
          </p>
        </section>
        <section aria-labelledby="metodologia" className="flex flex-col gap-2">
          <h2 id="metodologia" className="font-heading text-h5 text-fg">
            {t('methodology')}
          </h2>
          <p className="text-body whitespace-pre-line text-fg">{i.methodology}</p>
        </section>
      </div>
    </div>
  );
}

/** Rota /dados/$slug (3.1d): também abre por `republica://dados/<slug>`. */
export function IndicatorPage() {
  const t = useTranslations();
  const { slug } = useParams({ from: '/dados/$slug' });
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const locale = useLocale();
  const query = useQuery({
    queryKey: [...KEY, 'indicator', slug, locale],
    queryFn: () => api.indicators.get(valid.data ?? ''),
    enabled: valid.success,
  });
  const notFound =
    !valid.success || (query.error instanceof ApiClientError && query.error.status === 404);
  return (
    <ObservatoryGate>
      {notFound ? (
        <EmptyState message={t('observatory.empty')} className="m-8" />
      ) : query.isPending ? (
        <LoadingState label={t('states.loading')} className="m-8" />
      ) : query.isError ? (
        <div className="m-8">
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <IndicatorView i={query.data} />
      )}
    </ObservatoryGate>
  );
}
