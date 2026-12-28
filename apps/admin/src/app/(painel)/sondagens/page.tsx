import { formatDateTime } from '@republica/localization/format';
import { buttonVariants, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import { ADMIN_POLL_PHASES, type AdminPoll } from '@republica/validation';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Pagination } from '@republica/management/components/content-list';
import { PollPhaseBadge } from '@republica/management/components/poll-phase';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.polls');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
type Phase = AdminPoll['phase'];
const isPhase = (v: string | undefined): v is Phase =>
  (ADMIN_POLL_PHASES as readonly string[]).includes(v ?? '');

/**
 * Sondagens no painel (entrega 2.6b): rascunhos, abertas e fechadas, mais recentes
 * primeiro. Só com `poll:manage` (a API volta a verificar cada pedido).
 */
export default async function PollsPage({ searchParams }: PageProps<'/sondagens'>) {
  const t = await getTranslations('admin.polls');
  const tp = await getTranslations('polls');
  const te = await getTranslations('admin.editor.errors');
  const query = await searchParams;
  const fase = first(query.fase);
  const phase = isPhase(fase) ? fase : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'polls');
  const page = allowed
    ? await (
        await authedApi()
      ).admin.polls
        .list({ ...(phase && { phase }), ...(cursor && { cursor }) })
        .catch(() => null)
    : null;
  /** Data de fecho conforme a fase (um rascunho pode não a ter ainda). */
  const closing = (poll: AdminPoll) => {
    const date = formatDateTime(poll.closesAt, LOCALE);
    if (!date) return t('noClosesAt');
    return poll.phase === 'closed' ? t('closedOn', { date }) : t('closesOn', { date });
  };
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
          <Link href="/sondagens/nova" className={buttonVariants({ size: 'sm' })}>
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
              {([undefined, ...ADMIN_POLL_PHASES] as const).map((p) => (
                <li key={p ?? 'all'}>
                  <Link
                    href={p ? `/sondagens?fase=${p}` : '/sondagens'}
                    aria-current={p === phase ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      p === phase
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {t(`phases.${p ?? 'all'}`)}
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
              <ul aria-label={t(`phases.${phase ?? 'all'}`)} className="divide-y divide-line">
                {page.data.map((poll) => (
                  <li key={poll.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <PollPhaseBadge phase={poll.phase} />
                      {poll.audience === 'members' && (
                        <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
                          {tp('membersOnly')}
                        </span>
                      )}
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`/sondagens/${poll.id}`} className="hover:underline">
                        {poll.question}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>{closing(poll)}</span>
                      {poll.phase !== 'draft' && (
                        <span>{tp('participants', { count: poll.participants })}</span>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path="/sondagens"
              filters={{ fase: phase }}
              cursor={cursor}
              nextCursor={page.nextCursor}
            />
          )}
        </>
      )}
    </div>
  );
}
