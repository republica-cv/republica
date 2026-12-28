import { buttonVariants, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import {
  VOLUNTEER_OPPORTUNITY_STATUSES,
  type VolunteerOpportunityStatus,
} from '@republica/validation';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Pagination } from '@republica/management/components/content-list';
import { OpportunityStatusBadge } from '@republica/management/components/opportunity-status';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.volunteering');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const isStatus = (v: string | undefined): v is VolunteerOpportunityStatus =>
  (VOLUNTEER_OPPORTUNITY_STATUSES as readonly string[]).includes(v ?? '');

/**
 * Voluntariado no painel (entrega 2.10b): as oportunidades do meu território (rascunhos,
 * abertas e fechadas). Só com `volunteer:manage` (a API volta a verificar cada pedido).
 */
export default async function VolunteeringPage({ searchParams }: PageProps<'/voluntariado'>) {
  const t = await getTranslations('admin.volunteering');
  const te = await getTranslations('admin.editor.errors');
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isStatus(estado) ? estado : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'volunteering');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.volunteering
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
          <Link href="/voluntariado/nova" className={buttonVariants({ size: 'sm' })}>
            <Plus aria-hidden />
            {t('new')}
          </Link>
        )}
      </header>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`, { count: 0 })}</FormMessage>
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
              {([undefined, ...VOLUNTEER_OPPORTUNITY_STATUSES] as const).map((s) => (
                <li key={s ?? 'all'}>
                  <Link
                    href={s ? `/voluntariado?estado=${s}` : '/voluntariado'}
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
                {page.data.map((o) => (
                  <li key={o.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <OpportunityStatusBadge status={o.status} />
                      {o.municipality && (
                        <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
                          {o.municipality.name}
                        </span>
                      )}
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`/voluntariado/${o.id}`} className="hover:underline">
                        {o.title}
                      </Link>
                    </h2>
                    <p className="text-caption text-fg-muted">{t('counts', o.applications)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path="/voluntariado"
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
