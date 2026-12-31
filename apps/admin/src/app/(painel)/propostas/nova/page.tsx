import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditorPage } from '@republica/management/components/content-editor';
import { ProposalForm } from '@republica/management/components/proposal-form';
import { createProposalAction } from '@/lib/cms/actions';
import { loadTerritory } from '@/lib/cms/load';
import { CONTENT_PATHS } from '@/lib/cms/paths';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('proposals') };
}

export default async function NewProposalPage() {
  const t = await getTranslations('admin.editor.new');
  return (
    <EditorPage back={CONTENT_PATHS.proposals} title={t('proposals')}>
      <ProposalForm
        proposal={null}
        territory={await loadTerritory()}
        action={createProposalAction}
      />
    </EditorPage>
  );
}
