import { ApiClientError } from '@republica/api-client';
import { ErrorState } from '@republica/ui';
import { idSchema, type Poll } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { Breadcrumbs, PageShell } from '@/components/content/page-header';
import { PollCard } from '@/components/polls/poll-card';
import { authedApi } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { outcomeFrom, pollsPath } from '@/lib/polls/present';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { pageAlternates } from '@/lib/seo';

/** A sondagem (uma vez por pedido: metadados e página); null se não existe ou é rascunho. */
const loadPoll = cache(async (locale: string, id: string): Promise<Poll | null | 'error'> => {
  if (!idSchema.safeParse(id).success) return null;
  try {
    return await (await authedApi(locale)).polls.get(id);
  } catch (e) {
    return e instanceof ApiClientError && e.status === 404 ? null : 'error';
  }
});

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/sondagens/[id]'>): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: 'polls' });
  const poll = await loadPoll(locale, id);
  const title = poll && poll !== 'error' ? poll.question : t('title');
  return { title, alternates: pageAlternates(pollsPath({ id }), locale) };
}

/** Uma sondagem (entrega 2.6b): a ligação que se partilha. Só com a flag `polls`. */
export default async function PollPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/sondagens/[id]'>) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'polls')) notFound();
  const poll = await loadPoll(locale, id);
  if (!poll) notFound();
  const t = await getTranslations('polls');
  const to = await getTranslations('organizations');
  const query = await searchParams;
  // As de uma organização (3B.7c): o caminho passa pela página dela.
  const owner = poll !== 'error' ? poll.organization : null;
  const crumbs = owner
    ? [
        { label: to('title'), href: ORGANIZATIONS_PATH },
        { label: owner.name, href: organizationPath(owner.slug) },
        { label: t('title'), href: pollsPath({ organization: owner.slug }) },
      ]
    : [{ label: t('title'), href: pollsPath({}) }];

  return (
    <PageShell>
      <Breadcrumbs items={[...crumbs, { label: poll === 'error' ? t('title') : poll.question }]} />
      {poll === 'error' ? (
        <>
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <ErrorState message={t('error')} />
        </>
      ) : (
        <>
          <PollCard poll={poll} locale={locale} level={1} outcome={outcomeFrom(query, poll.id)} />
          <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
        </>
      )}
    </PageShell>
  );
}
