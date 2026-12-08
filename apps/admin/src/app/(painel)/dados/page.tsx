import { formatDate } from '@republica/localization/format';
import { buttonVariants, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import { INDICATOR_STATUSES, type IndicatorStatus } from '@republica/validation';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { IndicatorStatusBadge } from '@/components/indicator-status';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.observatory');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const isStatus = (v: string | undefined): v is IndicatorStatus =>
  (INDICATOR_STATUSES as readonly string[]).includes(v ?? '');

/**
 * Observatório no painel (entrega 3.1c): rascunhos, publicados e arquivados, os mais
 * recentemente mudados primeiro. Só com `data:manage` (a API volta a verificar).
 */
export default async function IndicatorsPage({ searchParams }: PageProps<'/dados'>) {
  const t = await getTranslations('admin.observatory');
  const tData = await getTranslations('observatory');
  const te = await getTranslations('admin.editor.errors');
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isStatus(estado) ? estado : undefined;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'data');
  const list = allowed
    ? await (
        await authedApi()
      ).admin.indicators
        .list({ ...(status && { status }) })
        .catch(() => null)
    : null;
  const done = first(query.feito);
  const error = first(query.erro);

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <p className="text-body text-fg-muted">{t('intro')}</p>
        </div>
        {allowed && (
          <Link href="/dados/novo" className={buttonVariants({ size: 'sm' })}>
            <Plus aria-hidden />
            {t('new')}
          </Link>
        )}
      </header>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {error && (
        <FormMessage tone="error">{te.has(error) ? te(error) : te('unavailable')}</FormMessage>
      )}
      {!allowed ? (
        <ErrorState message={te('forbidden')} />
      ) : (
        <>
          <nav aria-label={t('filter')}>
            <ul className="flex flex-wrap gap-2">
              {([undefined, ...INDICATOR_STATUSES] as const).map((s) => (
                <li key={s ?? 'all'}>
                  <Link
                    href={s ? `/dados?estado=${s}` : '/dados'}
                    aria-current={s === status ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      s === status
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {t(`filters.${s ?? 'all'}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Card className="px-5">
            {!list ? (
              <ErrorState message={t('error')} />
            ) : list.data.length === 0 ? (
              <EmptyState message={t('empty')} />
            ) : (
              <ul aria-label={t(`filters.${status ?? 'all'}`)} className="divide-y divide-line">
                {list.data.map((i) => (
                  <li key={i.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <IndicatorStatusBadge status={i.status} />
                      <span className="text-caption text-fg-muted">
                        {tData(`themes.${i.theme}`)} · {tData(`frequency.${i.frequency}`)}
                      </span>
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`/dados/${i.id}`} className="hover:underline">
                        {i.title}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>{t('valuesCount', { count: i.valuesCount })}</span>
                      <span>{t('updated', { date: formatDate(i.updatedAt, LOCALE) ?? '' })}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
