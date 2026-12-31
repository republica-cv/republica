'use client';

import { SubmitButton, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useActionState, useState, type FormEvent } from 'react';
import { DOCUMENT_MAX_MB, fileError, type EditorAction, type EditorState } from '../form';
import { uploadPdfDirect, type DirectUpload } from './direct-upload';
import { EditorError, useEditor } from './editor-shared';
import { HiddenFields } from './hidden-fields';

/**
 * Carregar (ou substituir, antes de publicar) o PDF da versão em vigor. Com JavaScript,
 * o ficheiro vai diretamente para o storage (sem limite do servidor do painel); sem
 * JavaScript, o formulário envia-o pela ação do servidor.
 */
export function UploadFileForm({
  id,
  version,
  replace,
  base,
  action: uploadAction,
  upload,
  hidden,
}: {
  id: string;
  version: number;
  replace: boolean;
  /** O caminho dos documentos no painel. */
  base: string;
  /** Envio pelo servidor do painel (sem JavaScript). */
  action: EditorAction;
  upload: DirectUpload;
  hidden?: Record<string, string> | undefined;
}) {
  const t = useTranslations('admin.editor.files');
  const router = useRouter();
  const [state, action] = useActionState(uploadAction, {} as EditorState);
  const [direct, setDirect] = useState<EditorState | null>(null);
  const [busy, setBusy] = useState(false);
  const { error, general } = useEditor(direct ?? state);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const input = event.currentTarget.elements.namedItem('file') as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file || file.size === 0) {
      setDirect(fileError('fileRequired'));
      return;
    }
    setBusy(true);
    const problem = await uploadPdfDirect(upload, id, version, file);
    if (problem) {
      setDirect(problem);
      setBusy(false);
      return;
    }
    setDirect(null);
    router.push(`${base}/${id}?ficheiro=1`);
    router.refresh();
    setBusy(false);
  }

  return (
    <form
      key={state.attempt ?? 0}
      action={action}
      onSubmit={onSubmit}
      encType="multipart/form-data"
      noValidate
      className="flex flex-col gap-3"
    >
      <HiddenFields fields={hidden} />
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
          busy={busy}
        />
      </div>
    </form>
  );
}
