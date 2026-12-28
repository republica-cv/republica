import { formatEventWhen } from '@republica/localization/format';
import { buttonVariants, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import { EVENT_STATUSES, type EventStatus } from '@republica/validation';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Pagination } from '@republica/management/components/content-list';
import { EventStatusBadge } from '@republica/management/components/event-status';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const isStatus = (v: string | undefined): v is EventStatus =>
  (EVENT_STATUSES as readonly string[]).includes(v ?? '');

/**
 * Eventos no painel (entrega 2.9b): rascunhos, publicados e cancelados, mais recentes
 * primeiro. Só com `event:manage` (a API volta a verificar cada pedido).
 */
export default async function EventsPage({ searchParams }: PageProps<'/eventos'>) {
  const t = await getTranslations('admin.events');
  const te = await getTranslations('admin.editor.errors');
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isStatus(estado) ? estado : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'events');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.events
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
          <Link href="/eventos/novo" className={buttonVariants({ size: 'sm' })}>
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
              {([undefined, ...EVENT_STATUSES] as const).map((s) => (
                <li key={s ?? 'all'}>
                  <Link
                    href={s ? `/eventos?estado=${s}` : '/eventos'}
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
                {page.data.map((event) => (
                  <li key={event.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <EventStatusBadge status={event.status} />
                      {event.audience === 'members' && (
                        <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
                          {t('audience.members')}
                        </span>
                      )}
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`/eventos/${event.id}`} className="hover:underline">
                        {event.title}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>
                        {formatEventWhen(event.startsAt, event.endsAt, LOCALE, event.timeZone)}
                      </span>
                      <span>
                        {event.capacity === null
                          ? t('registered', { count: event.registered })
                          : t('registeredOf', {
                              count: event.registered,
                              capacity: event.capacity,
                            })}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path="/eventos"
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
