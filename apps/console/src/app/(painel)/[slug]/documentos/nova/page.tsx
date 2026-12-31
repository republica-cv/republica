import { EditorPage } from '@republica/management/components/content-editor';
import { DocumentForm } from '@republica/management/components/document-form';
import { ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  completeDocumentUploadAction,
  createDocumentAction,
  prepareDocumentUploadAction,
} from '@/lib/console/content';
import { contentPaths } from '@/lib/console/content-paths';
import { canManageDocuments, isWritable, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('documents') };
}

/** Novo documento da organização (o PDF pode ir já, na versão 1). */
export default async function NewDocumentPage({ params }: PageProps<'/[slug]/documentos/nova'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null;
  if (!canManageDocuments(org)) notFound();
  if (!isWritable(org)) {
    const te = await getTranslations('admin.editor.errors');
    return <ErrorState message={te('readOnly')} />;
  }
  const t = await getTranslations('admin.editor.new');
  const base = contentPaths(org.slug).documents;
  return (
    <EditorPage back={base} title={t('documents')}>
      <DocumentForm
        document={null}
        action={createDocumentAction}
        base={base}
        upload={{
          prepare: prepareDocumentUploadAction.bind(null, org.slug),
          complete: completeDocumentUploadAction.bind(null, org.slug),
        }}
        hidden={{ organization: org.slug }}
      />
    </EditorPage>
  );
}
