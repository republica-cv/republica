import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditorPage, readNotice, StatusPanel } from '@/components/editor/page';
import { ProposalForm } from '@/components/editor/proposal-form';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404, loadTerritory, publicUrl } from '@/lib/cms/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.edit');
  return { title: t('proposals') };
}

export default async function EditProposalPage({
  params,
  searchParams,
}: PageProps<'/propostas/[id]'>) {
  const { id } = await params;
  const api = await authedApi();
  const [proposal, territory, me, notice] = await Promise.all([
    loadOr404(() => api.cms.proposals.get(id)),
    loadTerritory(),
    getMe(),
    readNotice(await searchParams),
  ]);
  return (
    <EditorPage
      section="proposals"
      title={proposal.title}
      notice={notice}
      publicHref={publicUrl.proposal(proposal)}
      aside={
        <StatusPanel
          section="proposals"
          id={proposal.id}
          status={proposal.status}
          version={proposal.version}
          permissions={me?.permissions ?? []}
        />
      }
    >
      <ProposalForm proposal={proposal} territory={territory} initialFields={notice.fields} />
    </EditorPage>
  );
}
