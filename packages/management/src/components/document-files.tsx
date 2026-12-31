import type { CmsDocument } from '@republica/validation';
import { Download, FileText } from 'lucide-react';
import { formatFileSize } from '@republica/localization/format';
import { getLocale, getTranslations } from 'next-intl/server';
import type { EditorAction } from '../form';
import type { DirectUpload } from './direct-upload';
import { UploadFileForm } from './upload-file-form';

/**
 * Ficheiros (PDF) das versões de um documento: descarregar (ligação temporária) e
 * carregar o da versão em vigor. Publicado com ficheiro: a versão fica fechada. `base`: o
 * caminho dos documentos no painel (descarregar passa pela rota dele).
 */
export async function FilesPanel({
  document: d,
  base,
  uploadAction,
  upload,
  hidden,
}: {
  document: CmsDocument & { version: number };
  base: string;
  uploadAction: EditorAction;
  upload: DirectUpload;
  hidden?: Record<string, string> | undefined;
}) {
  const t = await getTranslations('admin.editor.files');
  const locale = await getLocale();
  const current = d.versions.find((v) => v.version === d.currentVersion);
  const locked = Boolean(current?.hasFile && d.publishedAt);
  const size = (bytes: number | null) => (bytes === null ? '' : formatFileSize(bytes, locale));

  return (
    <section
      aria-labelledby="sec-ficheiros"
      className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
    >
      <h2 id="sec-ficheiros" className="font-heading text-h5 text-fg">
        {t('title')}
      </h2>
      <ul className="flex flex-col divide-y divide-line">
        {d.versions.map((v) => (
          <li key={v.version} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="flex items-center gap-2 text-body-sm text-fg">
              <FileText aria-hidden className="size-4 text-fg-muted" />
              {t('version', { n: v.version })}
              <span className="text-caption text-fg-muted">
                {v.hasFile ? t('size', { size: size(v.sizeBytes) }) : t('noFile')}
              </span>
            </span>
            {v.hasFile && (
              <a
                href={`${base}/${d.id}/versoes/${v.version}/ficheiro`}
                aria-label={t('downloadLabel', { n: v.version })}
                className="inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-link hover:underline"
              >
                <Download aria-hidden className="size-4" />
                {t('download')}
              </a>
            )}
          </li>
        ))}
      </ul>
      {locked ? (
        <p className="text-caption text-fg-muted">{t('lockedHint')}</p>
      ) : (
        <UploadFileForm
          id={d.id}
          version={d.currentVersion}
          replace={Boolean(current?.hasFile)}
          base={base}
          action={uploadAction}
          upload={upload}
          hidden={hidden}
        />
      )}
    </section>
  );
}
