import { formatDate } from '@republica/localization/format';
import { Button, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import { REPORT_CATEGORIES, type ModerationItem, type ReportCategory } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Pagination } from '@/components/content-list';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { config } from '@/lib/config';
import {
  moderateCommentAction,
  reactivateUserAction,
  suspendUserAction,
} from '@/lib/moderation/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.moderation');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

/** A categoria mais denunciada (proposta por defeito ao ocultar). */
function mostReported(item: ModerationItem): ReportCategory {
  const entries = Object.entries(item.reports.categories) as [ReportCategory, number][];
  return entries.sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'spam';
}

async function Item({
  item,
  view,
  canSuspend,
}: {
  item: ModerationItem;
  view: 'reported' | 'hidden';
  canSuspend: boolean;
}) {
  const t = await getTranslations('admin.moderation');
  const tc = await getTranslations('comments.categories');
  const tl = await getTranslations('admin.list');
  const c = item.comment;
  const headingId = `comentario-${c.id}`;
  const author = c.author ? (c.author.displayName ?? t('noName')) : t('deletedAuthor');
  /** Campos comuns dos formulários de decisão (função, não componente). */
  const hidden = (action: string) => (
    <>
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="vista" value={view} />
      <input type="hidden" name="action" value={action} />
    </>
  );

  return (
    <li>
      <article aria-labelledby={headingId} className="flex flex-col gap-3 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={headingId} className="font-heading text-h6 text-fg">
            {author}
          </h2>
          {c.author?.status === 'suspended' && (
            <span className="rounded-full bg-negative/10 px-2 py-0.5 text-caption text-negative">
              {t('suspended')}
            </span>
          )}
          {c.isDemo && (
            <span className="rounded-full bg-caution/10 px-2 py-0.5 text-caption text-caution">
              {tl('demo')}
            </span>
          )}
        </div>
        <p className="flex flex-wrap gap-x-3 text-caption text-fg-muted">
          {c.proposal && (
            <a
              href={`${config.webUrl}/propostas/${c.proposal.slug}`}
              className="text-link underline underline-offset-2"
            >
              {t('on', { title: c.proposal.title })}
            </a>
          )}
          <span>{t('written', { date: formatDate(c.createdAt, LOCALE) ?? '' })}</span>
        </p>
        <blockquote className="rounded-md bg-canvas-subtle p-3 text-body whitespace-pre-line text-fg">
          {c.body}
        </blockquote>

        {view === 'reported' ? (
          <div className="flex flex-col gap-1 text-body-sm text-fg">
            <p className="font-semibold">{t('reports', { count: item.reports.open })}</p>
            <ul className="flex flex-wrap gap-2">
              {(Object.entries(item.reports.categories) as [ReportCategory, number][]).map(
                ([category, count]) => (
                  <li
                    key={category}
                    className="rounded-full bg-fg/8 px-3 py-1 text-caption text-fg"
                  >
                    {tc(category)} · {count}
                  </li>
                ),
              )}
            </ul>
            {item.reports.notes.length > 0 && (
              <details>
                <summary className="min-h-11 cursor-pointer content-center font-semibold">
                  {t('notes')}
                </summary>
                <ul className="flex list-disc flex-col gap-1 pl-5">
                  {item.reports.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ) : (
          c.hiddenReason && (
            <p className="text-body-sm text-fg">
              {t('hiddenBecause', { reason: tc(c.hiddenReason) })}
            </p>
          )
        )}

        <div className="flex flex-wrap items-end gap-3">
          {view === 'reported' ? (
            <>
              <form action={moderateCommentAction} className="flex flex-wrap items-end gap-2">
                {hidden('hide')}
                <label className="flex flex-col gap-1 text-body-sm font-semibold text-fg">
                  {t('reason')}
                  <select
                    name="category"
                    defaultValue={mostReported(item)}
                    className={cn(fieldClass, 'min-h-11')}
                  >
                    {REPORT_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {tc(category)}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="submit" size="sm">
                  {t('hide')}
                </Button>
              </form>
              <form action={moderateCommentAction}>
                {hidden('dismiss')}
                <Button type="submit" size="sm" variant="secondary">
                  {t('dismiss')}
                </Button>
              </form>
            </>
          ) : (
            <form action={moderateCommentAction}>
              {hidden('restore')}
              <Button type="submit" size="sm" variant="secondary">
                {t('restore')}
              </Button>
            </form>
          )}
        </div>

        {canSuspend &&
          c.author &&
          (c.author.status === 'suspended' ? (
            <form action={reactivateUserAction}>
              <input type="hidden" name="userId" value={c.author.id} />
              <input type="hidden" name="vista" value={view} />
              <Button type="submit" size="sm" variant="ghost">
                {t('reactivate')}
              </Button>
            </form>
          ) : (
            <details className="rounded-md border border-line px-3">
              <summary className="min-h-11 cursor-pointer content-center text-body-sm font-semibold text-fg">
                {t('suspend')}
              </summary>
              <form action={suspendUserAction} className="flex flex-col gap-2 pb-3">
                <input type="hidden" name="userId" value={c.author.id} />
                <input type="hidden" name="vista" value={view} />
                <label htmlFor={`motivo-${c.id}`} className="text-body-sm font-semibold text-fg">
                  {t('suspendReason')}
                </label>
                <textarea
                  id={`motivo-${c.id}`}
                  name="reason"
                  rows={2}
                  minLength={3}
                  maxLength={500}
                  required
                  className={fieldClass}
                />
                <div>
                  <Button type="submit" size="sm" variant="destructive">
                    {t('suspendConfirm')}
                  </Button>
                </div>
              </form>
            </details>
          ))}
      </article>
    </li>
  );
}

/**
 * Moderação humana (entrega 2.4): comentários denunciados (ocultar com motivo ou manter)
 * e ocultados (restaurar). Suspender contas só com user:manage. Quem denunciou nunca
 * aparece. Cada decisão fica na auditoria (API).
 */
export default async function ModerationPage({ searchParams }: PageProps<'/moderacao'>) {
  const t = await getTranslations('admin.moderation');
  const query = await searchParams;
  const view = first(query.vista) === 'hidden' ? 'hidden' : 'reported';
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'moderation');
  const canSuspend = me?.permissions.includes('user:manage') ?? false;
  const page = allowed
    ? await (
        await authedApi()
      ).admin.moderation
        .list({ view, ...(cursor && { cursor }) })
        .catch(() => null)
    : null;
  const done = first(query.feito);
  const error = first(query.erro);

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <p className="text-body text-fg-muted">{t('intro')}</p>
      </header>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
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
              {(['reported', 'hidden'] as const).map((v) => (
                <li key={v}>
                  <Link
                    href={v === 'reported' ? '/moderacao' : '/moderacao?vista=hidden'}
                    aria-current={v === view ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      v === view
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {t(`views.${v}`)}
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
              <ul aria-label={t(`views.${view}`)} className="divide-y divide-line">
                {page.data.map((item) => (
                  <Item key={item.comment.id} item={item} view={view} canSuspend={canSuspend} />
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path="/moderacao"
              filters={{ vista: view === 'hidden' ? 'hidden' : undefined }}
              cursor={cursor}
              nextCursor={page.nextCursor}
            />
          )}
        </>
      )}
    </div>
  );
}
