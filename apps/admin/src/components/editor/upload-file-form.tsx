'use client';

import { SubmitButton, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { uploadDocumentFileAction } from '@/lib/cms/actions';
import { DOCUMENT_MAX_MB, type EditorState } from '@/lib/cms/form';
import { EditorError, useEditor } from './shared';

/** Carregar (ou substituir, antes de publicar) o PDF da versão em vigor. */
export function UploadFileForm({
  id,
  version,
  replace,
}: {
  id: string;
  version: number;
  replace: boolean;
}) {
  const t = useTranslations('admin.editor.files');
  const [state, action] = useActionState(uploadDocumentFileAction, {} as EditorState);
  const { error, general } = useEditor(state);
  return (
    <form
      key={state.attempt ?? 0}
      action={action}
      encType="multipart/form-data"
      noValidate
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="fileVersion" value={version} />
      <EditorError message={general} />
      <TextField
        name="file"
        id="ficheiro-pdf"
        type="file"
        accept="application/pdf,.pdf"
        label={t('label', { max: DOCUMENT_MAX_MB })}
        required
        className="py-2 file:mr-3 file:rounded-md file:border-0 file:bg-canvas-subtle file:px-3 file:py-1 file:text-body-sm file:text-fg"
        error={error('file')}
      />
      <div>
        <SubmitButton
          variant="secondary"
          label={replace ? t('replace', { n: version }) : t('upload', { n: version })}
          pending={t('uploading')}
        />
      </div>
    </form>
  );
}
