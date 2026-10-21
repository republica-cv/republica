import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DocumentForm } from '@/components/editor/document-form';
import { EditorPage } from '@/components/editor/page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('documents') };
}

export default async function NewDocumentPage() {
  const t = await getTranslations('admin.editor.new');
  return (
    <EditorPage section="documents" title={t('documents')}>
      <DocumentForm document={null} />
    </EditorPage>
  );
}
