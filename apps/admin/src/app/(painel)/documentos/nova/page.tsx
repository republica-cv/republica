import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditorPage } from '@republica/management/components/content-editor';
import { DocumentForm } from '@republica/management/components/document-form';
import {
  completeDocumentUploadAction,
  createDocumentAction,
  prepareDocumentUploadAction,
} from '@/lib/cms/actions';
import { CONTENT_PATHS } from '@/lib/cms/paths';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('documents') };
}

export default async function NewDocumentPage() {
  const t = await getTranslations('admin.editor.new');
  return (
    <EditorPage back={CONTENT_PATHS.documents} title={t('documents')}>
      <DocumentForm
        document={null}
        action={createDocumentAction}
        base={CONTENT_PATHS.documents}
        upload={{ prepare: prepareDocumentUploadAction, complete: completeDocumentUploadAction }}
      />
    </EditorPage>
  );
}
