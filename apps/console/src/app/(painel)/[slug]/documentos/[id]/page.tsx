import {
  EditorPage,
  readNotice,
  StatusPanel,
} from '@republica/management/components/content-editor';
import { FilesPanel } from '@republica/management/components/document-files';
import { DocumentForm, NewVersionForm } from '@republica/management/components/document-form';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import {
  completeDocumentUploadAction,
  newDocumentVersionAction,
  prepareDocumentUploadAction,
  transitionAction,
  updateDocumentAction,
  uploadDocumentFileAction,
} from '@/lib/console/content';
import { publicContentUrl } from '@/lib/console/content-load';
import { contentPaths } from '@/lib/console/content-paths';
import { canManageDocuments, loadOrganization } from '@/lib/console/load';
import { loadOr404 } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.edit');
  return { title: t('documents') };
}

/** Um documento da organização: dados, estado, PDFs das versões e versões novas. */
export default async function EditDocumentPage({
  params,
  searchParams,
}: PageProps<'/[slug]/documentos/[id]'>) {
  const { slug, id } = await params;
  const org = await loadOrganization(slug);
  if (!org) return null;
  if (!canManageDocuments(org)) notFound();
  const api = (await authedApi()).console.cms(org.slug);
  const [document, notice] = await Promise.all([
    loadOr404(() => api.documents.get(id)),
    readNotice(await searchParams),
  ]);
  const t = await getTranslations('admin.editor.newVersion');
  const base = contentPaths(org.slug).documents;
  const hidden = { organization: org.slug };
  const upload = {
    prepare: prepareDocumentUploadAction.bind(null, org.slug),
    complete: completeDocumentUploadAction.bind(null, org.slug),
  };
  return (
    <EditorPage
      back={base}
      title={document.title}
      notice={notice}
      publicHref={publicContentUrl(org.slug).document(document)}
      aside={
        <>
          <StatusPanel
            section="documents"
            id={document.id}
            status={document.status}
            version={document.version}
            permissions={org.permissions}
            action={transitionAction}
            hidden={hidden}
          />
          <FilesPanel
            document={document}
            base={base}
            uploadAction={uploadDocumentFileAction}
            upload={upload}
            hidden={hidden}
          />
          <section
            aria-labelledby="sec-versao"
            className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
          >
            <h2 id="sec-versao" className="font-heading text-h5 text-fg">
              {t('title')}
            </h2>
            <NewVersionForm document={document} action={newDocumentVersionAction} hidden={hidden} />
          </section>
        </>
      }
    >
      <DocumentForm
        document={document}
        initialFields={notice.fields}
        action={updateDocumentAction}
        base={base}
        upload={upload}
        hidden={hidden}
      />
    </EditorPage>
  );
}
