import { PROPOSAL_STATUSES } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ListPage, readListQuery } from '@republica/management/components/list-page';
import { authedApi, getMe } from '@/lib/auth/server';
import { proposalRows } from '@republica/management/cms/rows';
import { CONTENT_PATHS } from '@/lib/cms/paths';

const PAGE_SIZE = 20;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.nav');
  return { title: t('proposals') };
}

export default async function ProposalsPage({ searchParams }: PageProps<'/propostas'>) {
  const query = readListQuery(await searchParams, PROPOSAL_STATUSES);
  const t = await getTranslations();
  const me = await getMe();
  const result = await (
    await authedApi()
  ).cms.proposals
    .list({
      status: query.status,
      mine: query.mine || undefined,
      cursor: query.cursor,
      limit: PAGE_SIZE,
    })
    .then(async (page) => ({
      ok: true as const,
      rows: await proposalRows(page.data, CONTENT_PATHS),
      nextCursor: page.nextCursor,
    }))
    .catch(() => ({ ok: false as const }));

  return (
    <ListPage
      title={t('admin.nav.proposals')}
      path="/propostas"
      query={query}
      statuses={PROPOSAL_STATUSES.map((s) => ({ value: s, label: t(`proposals.status.${s}`) }))}
      result={result}
      newItem={
        me?.permissions.includes('proposal:create')
          ? { href: '/propostas/nova', label: t('admin.editor.new.proposals') }
          : undefined
      }
    />
  );
}
