import { formatDate } from '@republica/localization/format';
import { Button, ErrorState, FormMessage, indicatorChart, LineChart } from '@republica/ui';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { IndicatorForm, IndicatorValuesForm } from '@/components/indicator-form';
import { IndicatorStatusBadge } from '@/components/indicator-status';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';
import { config } from '@/lib/config';
import { indicatorCommandAction } from '@/lib/observatory/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.observatory');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
    >
      <h2 id={id} className="font-heading text-h5 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Botão de uma ação sobre o indicador (publicar, arquivar, apagar), sem JavaScript. */
function Command({
  id,
  command,
  label,
  variant,
}: {
  id: string;
  command: 'publish' | 'archive' | 'delete';
  label: string;
  variant: 'primary' | 'secondary';
}) {
  return (
    <form action={indicatorCommandAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="command" value={command} />
      <Button type="submit" size="sm" variant={variant} className="w-full">
        {label}
      </Button>
    </form>
  );
}

/**
 * Um indicador no painel (entrega 3.1c): editar, colar ou importar os valores (com a
 * pré-visualização do gráfico tal como no site), publicar, arquivar e apagar o rascunho.
 */
export default async function IndicatorPage({ params, searchParams }: PageProps<'/dados/[id]'>) {
  const { id } = await params;
  const t = await getTranslations('admin.observatory');
  const tData = await getTranslations('observatory');
  const te = await getTranslations('admin.editor');
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'data');
  const back = (
    <Link
      href="/dados"
      className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      {te('back')}
    </Link>
  );
  if (!allowed) {
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        {back}
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <ErrorState message={te('errors.forbidden')} />
      </div>
    );
  }

  const indicator = await loadOr404(async () => (await authedApi()).admin.indicators.get(id));
  const done = first(query.feito);
  const error = first(query.erro);
  const errorText = !error
    ? null
    : t.has(`errors.${error}`)
      ? t(`errors.${error}`)
      : te.has(`errors.${error}`)
        ? te(`errors.${error}`)
        : te('errors.unavailable');
  const chart = indicatorChart(indicator, LOCALE, (style, quarter, year) =>
    tData(`quarter.${style}`, { quarter, year }),
  );
  const archived = indicator.status === 'archived';

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <IndicatorStatusBadge status={indicator.status} />
          <span className="text-caption text-fg-muted">
            {tData(`themes.${indicator.theme}`)} · {tData(`frequency.${indicator.frequency}`)} ·{' '}
            {t('valuesCount', { count: indicator.valuesCount })} ·{' '}
            {t('updated', { date: formatDate(indicator.updatedAt, LOCALE) ?? '' })}
          </span>
        </div>
        <h1 className="font-editorial text-h2 text-fg">{indicator.title}</h1>
        {indicator.status === 'published' && (
          <a
            href={`${config.webUrl}/dados/${indicator.slug}`}
            className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
          >
            {t('viewOnSite')}
            <ExternalLink aria-hidden className="size-4" />
          </a>
        )}
      </div>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {errorText && <FormMessage tone="error">{errorText}</FormMessage>}

      <div className="grid gap-6 desktop:grid-cols-[1fr_20rem] desktop:items-start">
        <div className="order-2 flex min-w-0 flex-col gap-6 desktop:order-1">
          {archived ? (
            <p className="text-body text-fg-muted">{t('errors.archived')}</p>
          ) : (
            <>
              <IndicatorForm indicator={indicator} />
              <Panel id="sec-valores" title={t('sections.values')}>
                <IndicatorValuesForm indicator={indicator} />
              </Panel>
            </>
          )}
          {chart.points.length > 0 && (
            <Panel id="sec-previsao" title={t('sections.preview')}>
              <LineChart
                points={chart.points}
                ticks={chart.ticks}
                label={tData('chart', {
                  title: indicator.title,
                  count: chart.points.length,
                  from: chart.points[0]?.label ?? '',
                  to: chart.points[chart.points.length - 1]?.label ?? '',
                })}
              />
            </Panel>
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          <Panel id="sec-publicacao" title={t('sections.publication')}>
            {indicator.status === 'published' ? (
              <>
                <p className="text-body-sm text-fg-muted">{t('archiveHint')}</p>
                <Command
                  id={indicator.id}
                  command="archive"
                  label={t('archive')}
                  variant="secondary"
                />
              </>
            ) : (
              <>
                <p className="text-body-sm text-fg-muted">{t('publishHint')}</p>
                <Command
                  id={indicator.id}
                  command="publish"
                  label={archived ? t('republish') : t('publish')}
                  variant="primary"
                />
                {indicator.status === 'draft' && !indicator.publishedAt && (
                  <Command
                    id={indicator.id}
                    command="delete"
                    label={t('delete')}
                    variant="secondary"
                  />
                )}
              </>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
