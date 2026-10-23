import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DocumentForm, NewVersionForm } from '@/components/editor/document-form';
import { FilesPanel } from '@/components/editor/files';
import { EditorPage, readNotice, StatusPanel } from '@/components/editor/page';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404, publicUrl } from '@/lib/cms/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.edit');
  return { title: t('documents') };
}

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
      section="documents"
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
          />
          <FilesPanel document={document} />
          <section
            aria-labelledby="sec-versao"
            className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
          >
            <h2 id="sec-versao" className="font-heading text-h5 text-fg">
              {t('title')}
            </h2>
            <NewVersionForm document={document} />
          </section>
        </>
      }
    >
      <DocumentForm document={document} initialFields={notice.fields} />
    </EditorPage>
  );
}
