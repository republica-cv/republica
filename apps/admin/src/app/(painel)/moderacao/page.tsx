import { formatDate } from '@republica/localization/format';
import { Button, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import {
  REPORT_CATEGORIES,
  type DebateModerationItem,
  type GroupModerationItem,
  type ModerationItem,
  type ReportCategory,
} from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Pagination } from '@republica/management/components/content-list';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { moderateAction, reactivateUserAction, suspendUserAction } from '@/lib/moderation/actions';
import { MODERATION_KINDS, moderationPath, type ModerationKind } from '@/lib/moderation/paths';
import { webPath } from '@republica/deep-links';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.moderation');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';
const pill = (active: boolean) =>
  cn(
    'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
    active ? 'border-transparent bg-fg text-canvas' : 'border-line text-fg hover:bg-canvas-subtle',
  );

type Author = { id: string; displayName: string | null; status: string } | null;

/** Um conteúdo a moderar, seja comentário, debate ou grupo (mesma decisão, mesma auditoria). */
interface Entry {
  id: string;
  heading: string;
  byline: string | null;
  author: Author;
  link: { href: string; label: string } | null;
  createdAt: string;
  body: string | null;
  isDemo: boolean;
  hiddenReason: ReportCategory | null;
  reports: ModerationItem['reports'];
}

/** A categoria mais denunciada (proposta por defeito ao ocultar). */
function mostReported(reports: Entry['reports']): ReportCategory {
  const entries = Object.entries(reports.categories) as [ReportCategory, number][];
  return entries.sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'spam';
}

async function toEntries(
  items: (ModerationItem | DebateModerationItem | GroupModerationItem)[],
): Promise<Entry[]> {
  const t = await getTranslations('admin.moderation');
  const name = (a: Author) => (a ? (a.displayName ?? t('noName')) : t('deletedAuthor'));
  return items.map((item) => {
    if ('debate' in item) {
      const d = item.debate;
      return {
        id: d.id,
        heading: d.title,
        byline: t('by', { name: name(d.author) }),
        author: d.author,
        link: { href: `${config.webUrl}/agora/debates/${d.slug}`, label: t('openOnSite') },
        createdAt: d.createdAt,
        body: d.body,
        isDemo: d.isDemo,
        hiddenReason: d.hiddenReason,
        reports: item.reports,
      };
    }
    if ('group' in item) {
      const g = item.group;
      return {
        id: g.id,
        heading: g.name,
        byline: t('createdBy', { name: name(g.creator) }),
        author: g.creator,
        link: { href: `${config.webUrl}/agora/grupos/${g.slug}`, label: t('openOnSite') },
        createdAt: g.createdAt,
        body: g.description,
        isDemo: g.isDemo,
        hiddenReason: g.hiddenReason,
        reports: item.reports,
      };
    }
    const c = item.comment;
    const on = c.proposal
      ? {
          href: `${config.webUrl}${webPath({ kind: 'proposal', slug: c.proposal.slug })}`,
          title: c.proposal.title,
        }
      : c.debate
        ? { href: `${config.webUrl}/agora/debates/${c.debate.slug}`, title: c.debate.title }
        : null;
    return {
      id: c.id,
      heading: name(c.author),
      byline: null,
      author: c.author,
      link: on && { href: on.href, label: t('on', { title: on.title }) },
      createdAt: c.createdAt,
      body: c.body,
      isDemo: c.isDemo,
      hiddenReason: c.hiddenReason,
      reports: item.reports,
    };
  });
}

async function Item({
  entry: e,
  kind,
  view,
  canSuspend,
}: {
  entry: Entry;
  kind: ModerationKind;
  view: 'reported' | 'hidden';
  canSuspend: boolean;
}) {
  const t = await getTranslations('admin.moderation');
  const tc = await getTranslations('comments.categories');
  const tl = await getTranslations('admin.list');
  const headingId = `moderacao-${e.id}`;
  /** Campos comuns dos formulários (função, não componente). */
  const context = (
    <>
      <input type="hidden" name="tipo" value={kind} />
      <input type="hidden" name="vista" value={view} />
    </>
  );
  const decision = (action: string) => (
    <>
      <input type="hidden" name="id" value={e.id} />
      <input type="hidden" name="action" value={action} />
      {context}
    </>
  );

  return (
    <li>
      <article aria-labelledby={headingId} className="flex flex-col gap-3 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={headingId} className="font-heading text-h6 text-fg">
            {e.heading}
          </h2>
          {e.author?.status === 'suspended' && (
            <span className="rounded-full bg-negative/10 px-2 py-0.5 text-caption text-negative">
              {t('suspended')}
            </span>
          )}
          {e.isDemo && (
            <span className="rounded-full bg-caution/10 px-2 py-0.5 text-caption text-caution">
              {tl('demo')}
            </span>
          )}
        </div>
        <p className="flex flex-wrap gap-x-3 text-caption text-fg-muted">
          {e.byline && <span>{e.byline}</span>}
          {e.link && (
            <a href={e.link.href} className="text-link underline underline-offset-2">
              {e.link.label}
            </a>
          )}
          <span>{t('written', { date: formatDate(e.createdAt, LOCALE) ?? '' })}</span>
        </p>
        {e.body && (
          <blockquote className="rounded-md bg-canvas-subtle p-3 text-body whitespace-pre-line text-fg">
            {e.body}
          </blockquote>
        )}

        {view === 'reported' ? (
          <div className="flex flex-col gap-1 text-body-sm text-fg">
            <p className="font-semibold">{t('reports', { count: e.reports.open })}</p>
            <ul className="flex flex-wrap gap-2">
              {(Object.entries(e.reports.categories) as [ReportCategory, number][]).map(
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
            {e.reports.notes.length > 0 && (
              <details>
                <summary className="min-h-11 cursor-pointer content-center font-semibold">
                  {t('notes')}
                </summary>
                <ul className="flex list-disc flex-col gap-1 pl-5">
                  {e.reports.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ) : (
          e.hiddenReason && (
            <p className="text-body-sm text-fg">
              {t('hiddenBecause', { reason: tc(e.hiddenReason) })}
            </p>
          )
        )}

        <div className="flex flex-wrap items-end gap-3">
          {view === 'reported' ? (
            <>
              <form action={moderateAction} className="flex flex-wrap items-end gap-2">
                {decision('hide')}
                <label className="flex flex-col gap-1 text-body-sm font-semibold text-fg">
                  {t('reason')}
                  <select
                    name="category"
                    defaultValue={mostReported(e.reports)}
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
              <form action={moderateAction}>
                {decision('dismiss')}
                <Button type="submit" size="sm" variant="secondary">
                  {t(`dismissKind.${kind}`)}
                </Button>
              </form>
            </>
          ) : (
            <form action={moderateAction}>
              {decision('restore')}
              <Button type="submit" size="sm" variant="secondary">
                {t('restore')}
              </Button>
            </form>
          )}
        </div>

        {canSuspend &&
          e.author &&
          (e.author.status === 'suspended' ? (
            <form action={reactivateUserAction}>
              <input type="hidden" name="userId" value={e.author.id} />
              {context}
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
                <input type="hidden" name="userId" value={e.author.id} />
                {context}
                <label htmlFor={`motivo-${e.id}`} className="text-body-sm font-semibold text-fg">
                  {t('suspendReason')}
                </label>
                <textarea
                  id={`motivo-${e.id}`}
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

/** A página pedida do tipo escolhido (null se a API falhar). */
async function loadPage(kind: ModerationKind, view: 'reported' | 'hidden', cursor?: string) {
  const { moderation, agora } = (await authedApi()).admin;
  const query = { view, ...(cursor && { cursor }) };
  try {
    if (kind === 'debates') return await agora.debates(query);
    if (kind === 'groups') return await agora.groups(query);
    return await moderation.list(query);
  } catch {
    return null;
  }
}

/**
 * Moderação humana: comentários (entrega 2.4), debates e grupos da Ágora (2.8), denunciados
 * (ocultar com motivo ou manter) e ocultados (restaurar). Suspender contas só com
 * user:manage. Quem denunciou nunca aparece. Cada decisão fica na auditoria (API).
 */
export default async function ModerationPage({ searchParams }: PageProps<'/moderacao'>) {
  const t = await getTranslations('admin.moderation');
  const query = await searchParams;
  const view = first(query.vista) === 'hidden' ? 'hidden' : 'reported';
  const tipo = first(query.tipo);
  const kind: ModerationKind = tipo === 'debates' || tipo === 'groups' ? tipo : 'comments';
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'moderation');
  const canSuspend = me?.permissions.includes('user:manage') ?? false;
  const page = allowed ? await loadPage(kind, view, cursor) : null;
  const entries = page ? await toEntries(page.data) : [];
  const done = first(query.feito);
  const doneKey =
    done && (t.has(`doneKind.${kind}.${done}`) ? `doneKind.${kind}.${done}` : `done.${done}`);
  const error = first(query.erro);

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <p className="text-body text-fg-muted">{t('intro')}</p>
      </header>
      {doneKey && t.has(doneKey) && <FormMessage tone="success">{t(doneKey)}</FormMessage>}
      {error && (
        <FormMessage tone="error">
          {t.has(`errors.${error}`) ? t(`errors.${error}`) : t('errors.unavailable')}
        </FormMessage>
      )}
      {!allowed ? (
        <ErrorState message={t('errors.forbidden')} />
      ) : (
        <>
          <nav aria-label={t('kindFilter')}>
            <ul className="flex flex-wrap gap-2">
              {MODERATION_KINDS.map((k) => (
                <li key={k}>
                  <Link
                    href={moderationPath({ kind: k, view })}
                    aria-current={k === kind ? 'page' : undefined}
                    className={pill(k === kind)}
                  >
                    {t(`kinds.${k}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label={t('filter')}>
            <ul className="flex flex-wrap gap-2">
              {(['reported', 'hidden'] as const).map((v) => (
                <li key={v}>
                  <Link
                    href={moderationPath({ kind, view: v })}
                    aria-current={v === view ? 'page' : undefined}
                    className={pill(v === view)}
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
            ) : entries.length === 0 ? (
              <EmptyState message={t('empty')} />
            ) : (
              <ul
                aria-label={`${t(`kinds.${kind}`)}: ${t(`views.${view}`)}`}
                className="divide-y divide-line"
              >
                {entries.map((entry) => (
                  <Item
                    key={entry.id}
                    entry={entry}
                    kind={kind}
                    view={view}
                    canSuspend={canSuspend}
                  />
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path="/moderacao"
              filters={{
                tipo: kind === 'comments' ? undefined : kind,
                vista: view === 'hidden' ? 'hidden' : undefined,
              }}
              cursor={cursor}
              nextCursor={page.nextCursor}
            />
          )}
        </>
      )}
    </div>
  );
}
