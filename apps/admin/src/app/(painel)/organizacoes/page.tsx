import { formatDate } from '@republica/localization/format';
import { Card, cn, EmptyState, ErrorState } from '@republica/ui';
import { ORGANIZATION_STATUSES, type OrganizationStatus } from '@republica/validation';
import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.organizations');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
/** Filtros: os pedidos primeiro (o que espera decisão), depois os outros estados e todas. */
const FILTERS = [...ORGANIZATION_STATUSES, 'all'] as const;
type Filter = (typeof FILTERS)[number];

/**
 * Organizações e pedidos (3B.4b), para a equipa da plataforma: só o público, o estado e
 * as datas. Nunca os membros nem quem fez o pedido (ADR-019).
 */
export default async function OrganizationsPage({ searchParams }: PageProps<'/organizacoes'>) {
  const t = await getTranslations();
  const query = await searchParams;
  const wanted = first(query.estado) ?? 'requested';
  const filter: Filter = (FILTERS as readonly string[]).includes(wanted)
    ? (wanted as Filter)
    : 'requested';
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'organizations');
  const list = allowed
    ? await (
        await authedApi()
      ).admin.organizations
        .list(filter === 'all' ? {} : { status: filter as OrganizationStatus })
        .catch(() => null)
    : null;
  const label = (f: Filter) =>
    f === 'all' ? t('admin.organizations.all') : t(`console.status.${f}`);

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="font-editorial text-h2 text-fg">{t('admin.organizations.title')}</h1>
        <p className="text-body text-fg-muted">{t('admin.organizations.intro')}</p>
      </header>
      {!allowed ? (
        <ErrorState message={t('admin.organizations.errors.forbidden')} />
      ) : (
        <>
          <nav aria-label={t('admin.organizations.filter')}>
            <ul className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <li key={f}>
                  <Link
                    href={f === 'requested' ? '/organizacoes' : `/organizacoes?estado=${f}`}
                    aria-current={f === filter ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      f === filter
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {label(f)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Card className="px-5">
            {!list ? (
              <ErrorState message={t('admin.organizations.error')} />
            ) : list.data.length === 0 ? (
              <EmptyState message={t('admin.organizations.empty')} />
            ) : (
              <ul aria-label={label(filter)} className="divide-y divide-line">
                {list.data.map((o) => (
                  <li key={o.slug}>
                    <Link
                      href={`/organizacoes/${encodeURIComponent(o.slug)}`}
                      className="flex min-h-11 items-center gap-3 py-4 hover:bg-canvas-subtle"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-heading text-h6 text-fg">{o.name}</span>
                          {o.isDemo && (
                            <span className="rounded-full bg-caution/10 px-2 py-0.5 text-caption text-caution">
                              {t('admin.list.demo')}
                            </span>
                          )}
                        </span>
                        <span className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-fg-muted">
                          <span>{t(`console.kind.${o.kind}`)}</span>
                          <span>{t(`console.status.${o.status}`)}</span>
                          <span>
                            {t('admin.organizations.requestedAt', {
                              date: formatDate(o.requestedAt, LOCALE) ?? '',
                            })}
                          </span>
                        </span>
                      </span>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-fg-muted" />
                    </Link>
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
