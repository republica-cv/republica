import { formatAmount, formatDate } from '@republica/localization/format';
import { buttonVariants, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import { FINANCE_STATUSES, type FinanceStatus } from '@republica/validation';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Pagination } from '@republica/management/components/content-list';
import { FinanceStatusBadge } from '@republica/management/components/finance-status';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const isStatus = (v: string | undefined): v is FinanceStatus =>
  (FINANCE_STATUSES as readonly string[]).includes(v ?? '');

/**
 * Tesouraria no painel (entrega 3.2c): entradas por confirmar, publicadas e anuladas, as
 * mais recentes primeiro. Só com `finance:manage` (a API volta a verificar).
 */
export default async function FinancePage({ searchParams }: PageProps<'/financas'>) {
  const t = await getTranslations('admin.finance');
  const tPublic = await getTranslations('transparency');
  const te = await getTranslations('admin.editor.errors');
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isStatus(estado) ? estado : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'finance');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.finance
        .list({ ...(status && { status }), ...(cursor && { cursor }) })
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
          <Link href="/financas/nova" className={buttonVariants({ size: 'sm' })}>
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
              {([undefined, ...FINANCE_STATUSES] as const).map((s) => (
                <li key={s ?? 'all'}>
                  <Link
                    href={s ? `/financas?estado=${s}` : '/financas'}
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
            {!page ? (
              <ErrorState message={t('error')} />
            ) : page.data.length === 0 ? (
              <EmptyState message={t('empty')} />
            ) : (
              <ul aria-label={t(`filters.${status ?? 'all'}`)} className="divide-y divide-line">
                {page.data.map((e) => (
                  <li key={e.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <FinanceStatusBadge status={e.status} />
                      {e.canConfirm && (
                        <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
                          {t('toConfirm')}
                        </span>
                      )}
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`/financas/${e.id}`} className="hover:underline">
                        {e.description}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>{formatDate(`${e.date}T12:00:00Z`, LOCALE)}</span>
                      <span>{tPublic(`kind.${e.kind}`)}</span>
                      <span className="font-semibold text-fg">
                        {formatAmount(e.amount, LOCALE)}
                      </span>
                      {e.preparedBy && (
                        <span>{t('preparedBy', { name: e.preparedBy.name ?? t('noName') })}</span>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path="/financas"
              filters={{ estado: status }}
              cursor={cursor}
              nextCursor={page.nextCursor}
            />
          )}
        </>
      )}
    </div>
  );
}
