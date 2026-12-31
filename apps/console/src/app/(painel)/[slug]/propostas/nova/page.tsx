import { EditorPage } from '@republica/management/components/content-editor';
import { ProposalForm } from '@republica/management/components/proposal-form';
import { ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { createProposalAction } from '@/lib/console/content';
import { contentPaths } from '@/lib/console/content-paths';
import { canWriteProposals, isWritable, loadOrganization } from '@/lib/console/load';
import { loadTerritory } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('proposals') };
}

/** Nova proposta da organização: fica em rascunho até alguém a enviar para revisão. */
export default async function NewProposalPage({ params }: PageProps<'/[slug]/propostas/nova'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null;
  if (!canWriteProposals(org)) notFound();
  if (!isWritable(org)) {
    const te = await getTranslations('admin.editor.errors');
    return <ErrorState message={te('readOnly')} />;
  }
  const t = await getTranslations('admin.editor.new');
  return (
    <EditorPage back={contentPaths(org.slug).proposals} title={t('proposals')}>
      <ProposalForm
        proposal={null}
        territory={await loadTerritory()}
        action={createProposalAction}
        hidden={{ organization: org.slug }}
      />
    </EditorPage>
  );
}
