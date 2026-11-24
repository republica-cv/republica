import { cn, EmptyState, ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CursorPagination } from '@/components/content/pagination';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { PollCard } from '@/components/polls/poll-card';
import { Link } from '@/i18n/navigation';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { outcomeFrom } from '@/lib/polls/present';
import { pageAlternates, searchParam } from '@/lib/seo';

const PATH = '/agora/sondagens';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/sondagens'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'polls' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Sondagens (entrega 2.6b): abertas ou fechadas, mais recentes primeiro. Com sessão, cada
 * cartão diz se a pessoa já respondeu (a página não fica em cache). Só com a flag `polls`.
 */
export default async function PollsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/sondagens'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'polls')) notFound();
  const t = await getTranslations('polls');
  const query = await searchParams;
  const closed = searchParam(query, 'fase') === 'fechadas';
  const cursor = searchParam(query, 'cursor');
  // Sem sessão, o cliente não envia token e a API responde como ao público.
  const page = await load(async () =>
    (await authedApi(locale)).polls.list({
      phase: closed ? 'closed' : 'open',
      limit: 10,
      ...(cursor && { cursor }),
    }),
  );

  const tabs = [
    { key: 'open', href: PATH, active: !closed },
    { key: 'closed', href: `${PATH}?fase=fechadas`, active: closed },
  ] as const;

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
      </PageHeader>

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
              <PollCard poll={poll} locale={locale} outcome={outcomeFrom(query, poll.id)} />
            </li>
          ))}
        </ul>
      )}
      {page.ok && (
        <CursorPagination
          path={PATH}
          filters={{ fase: closed ? 'fechadas' : undefined }}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </PageShell>
  );
}
