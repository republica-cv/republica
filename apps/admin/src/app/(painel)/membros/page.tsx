import { formatDate } from '@republica/localization/format';
import { Button, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import {
  MEMBERSHIP_STATUSES,
  type AdminMembership,
  type MembershipStatus,
} from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Pagination } from '@republica/management/components/content-list';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { decideMembershipAction } from '@/lib/members/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.members');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const countryNames = new Intl.DisplayNames([LOCALE], { type: 'region' });

/** Um pedido: quem, onde, quando e (se pendente) aprovar ou recusar com motivo. */
async function Request({ item }: { item: AdminMembership }) {
  const t = await getTranslations('admin.members');
  const tl = await getTranslations('admin.list');
  const country = item.territory.diasporaCountry ?? '';
  const where = item.territory.municipality
    ? item.territory.municipality.name
    : t('diaspora', { country: countryNames.of(country) ?? country });
  const headingId = `pedido-${item.userId}`;
  return (
    <li>
      <article aria-labelledby={headingId} className="flex flex-col gap-3 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={headingId} className="font-heading text-h6 text-fg">
            {item.displayName ?? t('noName')}
          </h2>
          {item.isDemo && (
            <span className="rounded-full bg-caution/10 px-2 py-0.5 text-caption text-caution">
              {tl('demo')}
            </span>
          )}
        </div>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-fg-muted">
          <span>{where}</span>
          <span>{t('requested', { date: formatDate(item.requestedAt, LOCALE) ?? '' })}</span>
          {item.decidedAt && (
            <span>{t('decided', { date: formatDate(item.decidedAt, LOCALE) ?? '' })}</span>
          )}
        </p>
        {item.status === 'rejected' && item.decisionNote && (
          <p className="text-body-sm text-fg">{item.decisionNote}</p>
        )}
        {item.status === 'pending' && (
          <div className="flex flex-wrap items-start gap-3">
            <form action={decideMembershipAction}>
              <input type="hidden" name="userId" value={item.userId} />
              <input type="hidden" name="decision" value="approve" />
              <Button type="submit" size="sm">
                {t('approve')}
              </Button>
            </form>
            <details className="min-w-0 flex-1 rounded-md border border-line px-3">
              <summary className="min-h-11 cursor-pointer content-center text-body-sm font-semibold text-fg">
                {t('reject')}
              </summary>
              <form action={decideMembershipAction} className="flex flex-col gap-3 pb-3">
                <input type="hidden" name="userId" value={item.userId} />
                <input type="hidden" name="decision" value="reject" />
                <label
                  htmlFor={`nota-${item.userId}`}
                  className="text-body-sm font-semibold text-fg"
                >
                  {t('note')}
                </label>
                <textarea
                  id={`nota-${item.userId}`}
                  name="note"
                  maxLength={500}
                  rows={3}
                  className="rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                />
                <div>
                  <Button type="submit" size="sm" variant="secondary">
                    {t('confirmReject')}
                  </Button>
                </div>
              </form>
            </details>
          </div>
        )}
      </article>
    </li>
  );
}

/**
 * Pedidos de membro no âmbito da conta (entrega 2.2b). A API filtra pelo território e
 * decide cada aprovação; aqui só se mostra e se envia.
 */
export default async function MembersPage({ searchParams }: PageProps<'/membros'>) {
  const t = await getTranslations('admin.members');
  const tm = await getTranslations('membership.statuses');
  const query = await searchParams;
  const requested = first(query.estado) ?? '';
  const status: MembershipStatus = (MEMBERSHIP_STATUSES as readonly string[]).includes(requested)
    ? (requested as MembershipStatus)
    : 'pending';
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'members');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.memberships
        .list({ status, ...(cursor && { cursor }) })
        .catch(() => null)
    : null;
  const result = first(query.resultado);
  const error = first(query.erro);

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <p className="text-body text-fg-muted">{t('intro')}</p>
      </header>
      {result === 'aprovado' && <FormMessage tone="success">{t('approved')}</FormMessage>}
      {result === 'recusado' && <FormMessage tone="success">{t('rejected')}</FormMessage>}
      {error && (
        <FormMessage tone="error">
          {t.has(`errors.${error}`) ? t(`errors.${error}`) : t('errors.unavailable')}
        </FormMessage>
      )}
      {!allowed ? (
        <ErrorState message={t('errors.forbidden')} />
      ) : (
        <>
          <nav aria-label={t('filter')}>
            <ul className="flex flex-wrap gap-2">
              {MEMBERSHIP_STATUSES.map((s) => (
                <li key={s}>
                  <Link
                    href={s === 'pending' ? '/membros' : `/membros?estado=${s}`}
                    aria-current={s === status ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      s === status
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {tm(s)}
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
              <ul aria-label={tm(status)} className="divide-y divide-line">
                {page.data.map((item) => (
                  <Request key={item.userId} item={item} />
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path="/membros"
              filters={{ estado: status === 'pending' ? undefined : status }}
              cursor={cursor}
              nextCursor={page.nextCursor}
            />
          )}
        </>
      )}
    </div>
  );
}
