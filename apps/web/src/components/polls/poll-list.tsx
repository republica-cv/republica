import { cn, EmptyState, ErrorState } from '@republica/ui';
import { getTranslations } from 'next-intl/server';
import { CursorPagination } from '@/components/content/pagination';
import { PollCard } from '@/components/polls/poll-card';
import { Link } from '@/i18n/navigation';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { outcomeFrom, pollsPath } from '@/lib/polls/present';
import { searchParam } from '@/lib/seo';

/**
 * As sondagens abertas ou fechadas (mais recentes primeiro): as da plataforma (Ágora) ou as
 * de uma organização (3B.7c). Com sessão, cada cartão diz se a pessoa já respondeu e a API
 * mostra também as internas de que ela faz parte (a página não fica em cache).
 */
export async function PollList({
  locale,
  query,
  organization,
}: {
  locale: string;
  query: Record<string, string | string[] | undefined>;
  organization?: string | undefined;
}) {
  const t = await getTranslations('polls');
  const closed = searchParam(query, 'fase') === 'fechadas';
  const cursor = searchParam(query, 'cursor');
  // Sem sessão, o cliente não envia token e a API responde como ao público.
  const page = await load(async () =>
    (await authedApi(locale)).polls.list({
      phase: closed ? 'closed' : 'open',
      limit: 10,
      ...(organization && { organization }),
      ...(cursor && { cursor }),
    }),
  );
  const path = pollsPath({ organization });
  const tabs = [
    { key: 'open', href: path, active: !closed },
    { key: 'closed', href: pollsPath({ organization, closed: true }), active: closed },
  ] as const;

  return (
    <>
      <nav aria-label={t('phases.label')}>
        <ul className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={tab.active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                  tab.active
                    ? 'border-brand bg-brand text-on-brand'
                    : 'border-line text-fg hover:bg-fg/5',
                )}
              >
                {t(`phases.${tab.key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {!page.ok ? (
        <ErrorState message={t('error')} />
      ) : page.data.data.length === 0 ? (
        <EmptyState message={t(closed ? 'empty.closed' : 'empty.open')} />
      ) : (
        <ul
          aria-label={t(closed ? 'phases.closed' : 'phases.open')}
          className="flex flex-col gap-4"
        >
          {page.data.data.map((poll) => (
            <li key={poll.id}>
              <PollCard
                poll={poll}
                locale={locale}
                outcome={outcomeFrom(query, poll.id)}
                fromOrganization={organization}
              />
            </li>
          ))}
        </ul>
      )}
      {page.ok && (
        <CursorPagination
          path={path}
          filters={{ fase: closed ? 'fechadas' : undefined }}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </>
  );
}
