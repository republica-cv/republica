import { proposalRows } from '@republica/management/cms/rows';
import { ListPage, readListQuery } from '@republica/management/components/list-page';
import { PROPOSAL_STATUSES } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { contentPaths } from '@/lib/console/content-paths';
import { canWriteProposals, isWritable, loadOrganization } from '@/lib/console/load';

const PAGE_SIZE = 20;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('console.nav');
  return { title: t('proposals') };
}

/**
 * Propostas da organização (3B.8c-2). A direção e os editores veem todas, reveem e publicam;
 * os filiados só veem as suas, que escrevem e enviam para revisão. A API volta a verificar.
 */
export default async function ProposalsPage({
  params,
  searchParams,
}: PageProps<'/[slug]/propostas'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canWriteProposals(org)) notFound();
  const query = readListQuery(await searchParams, PROPOSAL_STATUSES);
  const t = await getTranslations();
  const paths = contentPaths(org.slug);
  const result = await (
    await authedApi()
  ).console
    .cms(org.slug)
    .proposals.list({
      status: query.status,
      mine: query.mine || undefined,
      cursor: query.cursor,
      limit: PAGE_SIZE,
    })
    .then(async (page) => ({
      ok: true as const,
      rows: await proposalRows(page.data, paths),
      nextCursor: page.nextCursor,
    }))
    .catch(() => ({ ok: false as const }));

  return (
    <ListPage
      title={t('console.nav.proposals')}
      path={paths.proposals}
      query={query}
      statuses={PROPOSAL_STATUSES.map((s) => ({ value: s, label: t(`proposals.status.${s}`) }))}
      result={result}
      // Para quem só escreve (os filiados e a coordenação de concelho).
      intro={
        org.permissions.includes('proposal:edit') ? undefined : t('console.content.memberHint')
      }
      newItem={
        isWritable(org)
          ? { href: `${paths.proposals}/nova`, label: t('admin.editor.new.proposals') }
          : undefined
      }
    />
  );
}
