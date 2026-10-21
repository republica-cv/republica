import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditorPage } from '@/components/editor/page';
import { ProposalForm } from '@/components/editor/proposal-form';
import { loadTerritory } from '@/lib/cms/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('proposals') };
}

export default async function NewProposalPage() {
  const t = await getTranslations('admin.editor.new');
  return (
    <EditorPage section="proposals" title={t('proposals')}>
      <ProposalForm proposal={null} territory={await loadTerritory()} />
    </EditorPage>
  );
}
