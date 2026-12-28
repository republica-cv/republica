import { ApiClientError, indicatorCsvUrl, indicatorReportUrl } from '@republica/api-client';
import { formatDate } from '@republica/localization/format';
import { buttonVariants, Card, ErrorState, LineChart } from '@republica/ui';
import { slugSchema, type Indicator } from '@republica/validation';
import { Download, ExternalLink, FileText, FlaskConical } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { Breadcrumbs, PageShell } from '@/components/content/page-header';
import { Change, observatoryText } from '@/components/observatory/indicator-card';
import { serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import {
  chartData,
  indicatorPath,
  OBSERVATORY_PATH,
  periodLabel,
  valueLabel,
} from '@/lib/observatory/present';
import { pageAlternates } from '@/lib/seo';

/** O indicador publicado (uma vez por pedido); null se não existe. */
const loadIndicator = cache(
  async (locale: string, slug: string): Promise<Indicator | null | 'error'> => {
    if (!slugSchema.safeParse(slug).success) return null;
    try {
      return await serverApi(locale).indicators.get(slug);
    } catch (e) {
      return e instanceof ApiClientError && e.status === 404 ? null : 'error';
    }
  },
);

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/dados/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'observatory' });
  const i = await loadIndicator(locale, slug);
  return {
    title: i && i !== 'error' ? i.title : t('title'),
    ...(i && i !== 'error' && i.description && { description: i.description }),
    alternates: pageAlternates(indicatorPath(slug), locale),
  };
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="font-heading text-h4 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Um indicador (entrega 3.1b): valor mais recente e variação, histórico em gráfico (com a
 * tabela de todos os valores), fonte, metodologia, última atualização e CSV. Só com a
 * flag `observatory`.
 */
export default async function IndicatorPage({ params }: PageProps<'/[locale]/dados/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'observatory')) notFound();
  const i = await loadIndicator(locale, slug);
  if (!i) notFound();
  const t = await getTranslations('observatory');
  const crumbs = (
    <Breadcrumbs
      items={[
        { label: t('title'), href: OBSERVATORY_PATH },
        { label: i === 'error' ? t('title') : i.title },
      ]}
    />
  );
  if (i === 'error') {
    return (
      <PageShell>
        {crumbs}
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <ErrorState message={t('error')} />
      </PageShell>
    );
  }

  const text = await observatoryText();
  const { points, ticks } = chartData(i, locale, text);
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <PageShell>
      {crumbs}
      <header className="flex flex-col gap-3">
        <p className="text-caption font-semibold text-fg-muted">
          {t(`themes.${i.theme}`)} · {t(`frequency.${i.frequency}`)}
        </p>
        <h1 className="font-editorial text-h2 text-fg desktop:text-h1">{i.title}</h1>
        {i.description && <p className="max-w-3xl text-body text-fg-muted">{i.description}</p>}
        {i.isDemo && (
          <p className="inline-flex items-center gap-2 self-start rounded-md bg-caution/10 px-3 py-2 text-body-sm text-caution">
            <FlaskConical aria-hidden className="size-4 shrink-0" />
            {t('demo')}
          </p>
        )}
      </header>

      {i.latest && (
        <Card className="flex flex-col gap-2 p-6">
          {/* O número que a página destaca (um só). */}
          <p className="font-heading text-[3rem] leading-none font-semibold text-fg">
            {valueLabel(i, i.latest.value, locale)}
          </p>
          <p className="text-body-sm text-fg-muted">
            {t('latest', { period: periodLabel(i, i.latest.period, locale, text) })}
          </p>
          <Change i={i} locale={locale} />
        </Card>
      )}

      {first && last && (
        <Section id="historico" title={t('history')}>
          <Card className="p-4 tablet:p-6">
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
          </Card>
          <details className="rounded-md border border-line bg-card">
            <summary className="flex min-h-11 cursor-pointer items-center px-4 text-body-sm font-semibold text-fg">
              {t('table.show', { count: points.length })}
            </summary>
            <div className="overflow-x-auto px-4 pb-4">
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
            </div>
          </details>
          <div className="flex flex-wrap gap-3">
            <a
              href={indicatorCsvUrl(config.publicApiUrl, i.slug)}
              download
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              <Download aria-hidden />
              {t('csv')}
            </a>
            <a
              href={indicatorReportUrl(config.publicApiUrl, i.slug, locale)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              <FileText aria-hidden />
              {t('pdf')}
            </a>
          </div>
        </Section>
      )}

      <div className="grid gap-6 desktop:grid-cols-2">
        <Section id="fonte" title={t('source')}>
          <p className="text-body text-fg">
            <a
              href={i.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-link underline underline-offset-2"
            >
              {t('sourceLink', { name: i.source.name })}
              <ExternalLink aria-hidden className="size-4 shrink-0" />
            </a>
          </p>
          <p className="text-body-sm text-fg-muted">
            {t('updated', { date: formatDate(i.updatedAt, locale) ?? '' })}
          </p>
        </Section>
        <Section id="metodologia" title={t('methodology')}>
          <p className="text-body whitespace-pre-line text-fg">{i.methodology}</p>
        </Section>
      </div>
    </PageShell>
  );
}
