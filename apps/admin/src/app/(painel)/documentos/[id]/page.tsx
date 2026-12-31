import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
  EditorPage,
  readNotice,
  StatusPanel,
} from '@republica/management/components/content-editor';
import { FilesPanel } from '@republica/management/components/document-files';
import { DocumentForm, NewVersionForm } from '@republica/management/components/document-form';
import { authedApi, getMe } from '@/lib/auth/server';
import {
  completeDocumentUploadAction,
  newDocumentVersionAction,
  prepareDocumentUploadAction,
  transitionAction,
  updateDocumentAction,
  uploadDocumentFileAction,
} from '@/lib/cms/actions';
import { loadOr404, publicUrl } from '@/lib/cms/load';
import { CONTENT_PATHS } from '@/lib/cms/paths';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.edit');
  return { title: t('documents') };
}

const upload = { prepare: prepareDocumentUploadAction, complete: completeDocumentUploadAction };

export default async function EditDocumentPage({
  params,
  searchParams,
}: PageProps<'/documentos/[id]'>) {
  const { id } = await params;
  const api = await authedApi();
  const [document, me, notice] = await Promise.all([
    loadOr404(() => api.cms.documents.get(id)),
    getMe(),
    readNotice(await searchParams),
  ]);
  const t = await getTranslations('admin.editor.newVersion');
  return (
    <EditorPage
      back={CONTENT_PATHS.documents}
      title={document.title}
      notice={notice}
      publicHref={publicUrl.document(document)}
      aside={
        <>
          <StatusPanel
            section="documents"
            id={document.id}
            status={document.status}
            version={document.version}
            permissions={me?.permissions ?? []}
            action={transitionAction}
          />
          <FilesPanel
            document={document}
            base={CONTENT_PATHS.documents}
            uploadAction={uploadDocumentFileAction}
            upload={upload}
          />
          <section
            aria-labelledby="sec-versao"
            className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
          >
            <h2 id="sec-versao" className="font-heading text-h5 text-fg">
              {t('title')}
            </h2>
            <NewVersionForm document={document} action={newDocumentVersionAction} />
          </section>
        </>
      }
    >
      <DocumentForm
        document={document}
        initialFields={notice.fields}
        action={updateDocumentAction}
        base={CONTENT_PATHS.documents}
        upload={upload}
      />
    </EditorPage>
  );
}
