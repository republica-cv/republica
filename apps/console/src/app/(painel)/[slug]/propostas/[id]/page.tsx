import {
  EditorPage,
  readNotice,
  StatusPanel,
} from '@republica/management/components/content-editor';
import { ProposalForm } from '@republica/management/components/proposal-form';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { transitionAction, updateProposalAction } from '@/lib/console/content';
import { publicContentUrl } from '@/lib/console/content-load';
import { contentPaths } from '@/lib/console/content-paths';
import { canWriteProposals, loadOrganization } from '@/lib/console/load';
import { loadOr404, loadTerritory } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.edit');
  return { title: t('proposals') };
}

/**
 * Uma proposta da organização: editar e mudar de estado. Os botões seguem as permissões na
 * organização (o filiado envia para revisão; a direção e os editores publicam); a API decide.
 */
export default async function EditProposalPage({
  params,
  searchParams,
}: PageProps<'/[slug]/propostas/[id]'>) {
  const { slug, id } = await params;
  const org = await loadOrganization(slug);
  if (!org) return null;
  if (!canWriteProposals(org)) notFound();
  const api = (await authedApi()).console.cms(org.slug);
  const [proposal, territory, notice] = await Promise.all([
    loadOr404(() => api.proposals.get(id)),
    loadTerritory(),
    readNotice(await searchParams),
  ]);
  const hidden = { organization: org.slug };
  return (
    <EditorPage
      back={contentPaths(org.slug).proposals}
      title={proposal.title}
      notice={notice}
      publicHref={publicContentUrl(org.slug).proposal(proposal)}
      aside={
        <StatusPanel
          section="proposals"
          id={proposal.id}
          status={proposal.status}
          version={proposal.version}
          permissions={org.permissions}
          action={transitionAction}
          hidden={hidden}
        />
      }
    >
      <ProposalForm
        proposal={proposal}
        territory={territory}
        initialFields={notice.fields}
        action={updateProposalAction}
        hidden={hidden}
      />
    </EditorPage>
  );
}
