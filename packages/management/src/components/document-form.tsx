'use client';

import { DOCUMENT_CATEGORIES, POLL_AUDIENCES, type CmsDocument } from '@republica/validation';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useActionState, useState, type FormEvent } from 'react';
import {
  DOCUMENT_MAX_MB,
  fileError,
  pdfProblem,
  type EditorAction,
  type EditorState,
} from '../form';
import { uploadPdfDirect, type DirectUpload } from './direct-upload';
import { EditorError, SaveBar, Section, useEditor } from './editor-shared';
import { HiddenFields } from './hidden-fields';

type Doc = CmsDocument & { version: number };

/**
 * Criar ou editar os dados de um documento, com a ação do painel (`action`), o caminho dos
 * documentos nele (`base`) e o envio direto do PDF (`upload`).
 */
export function DocumentForm({
  document: d,
  initialFields,
  action,
  base,
  upload,
  hidden,
}: {
  document: Doc | null;
  initialFields?: Record<string, string> | undefined;
  action: EditorAction;
  base: string;
  upload: DirectUpload;
  hidden?: Record<string, string> | undefined;
}) {
  const t = useTranslations();
  const tf = useTranslations('admin.editor.fields');
  const [state, formAction] = useActionState(action, {} as EditorState);
  const router = useRouter();
  // Erros do caminho com PDF (tratado no navegador, fora da ação do formulário).
  const [direct, setDirect] = useState<EditorState | null>(null);
  const [busy, setBusy] = useState(false);
  const { error, value, general } = useEditor(direct ?? state, initialFields);

  /**
   * Novo documento com PDF (com JavaScript): verifica o PDF, cria o documento sem o
   * ficheiro e envia-o diretamente para o storage. Sem PDF, ou a editar, segue a ação
   * normal do formulário (que também funciona sem JavaScript).
   */
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (d) return;
    const form = event.currentTarget;
    const file = (form.elements.namedItem('file') as HTMLInputElement | null)?.files?.[0];
    if (!file || file.size === 0) return;
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const problem = await pdfProblem(file);
    if (problem) {
      setDirect(fileError(problem));
      setBusy(false);
      return;
    }
    const data = new FormData(form);
    data.delete('file');
    data.set('pdf', '1');
    const result = await action(state, data);
    if (!result.created) {
      setDirect(result);
      setBusy(false);
      return;
    }
    // O documento já existe: abre-se o editor, com o erro do PDF se o envio falhar.
    const failed = await uploadPdfDirect(upload, result.created, 1, file);
    const erro = failed?.error ? `&erro=${failed.error}` : '';
    router.push(`${base}/${result.created}?criado=1${erro}`);
  }
  // Erros de uma etiqueta concreta ("tags.2") mostram-se no campo único das etiquetas.
  const tagsError =
    error('tags') ??
    (Object.keys(state.fields ?? {}).some((k) => k.startsWith('tags.'))
      ? t('admin.editor.errors.invalid')
      : undefined);

  return (
    <form
      key={state.attempt ?? 0}
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-6"
    >
      <HiddenFields fields={hidden} />
      {d && (
        <>
          <input type="hidden" name="id" value={d.id} />
          <input type="hidden" name="version" value={d.version} />
        </>
      )}
      <EditorError message={general} />
      <Section id="sec-identificacao" title={t('admin.editor.sections.identification')}>
        <TextField
          name="title"
          label={tf('title')}
          defaultValue={value('title', d?.title)}
          maxLength={200}
          required
          error={error('title')}
        />
        <SelectField
          name="category"
          label={tf('category')}
          options={DOCUMENT_CATEGORIES.map((c) => ({
            value: c,
            label: t(`documentsPage.categories.${c}`),
          }))}
          placeholder=""
          defaultValue={value('category', d?.category)}
          required
          error={error('category')}
        />
        <SelectField
          name="audience"
          label={tf('audience')}
          hint={t('admin.editor.hints.audience')}
          options={POLL_AUDIENCES.map((a) => ({
            value: a,
            label: t(`admin.editor.audience.${a}`),
          }))}
          defaultValue={value('audience', d?.audience ?? 'everyone')}
          error={error('audience')}
        />
        <TextAreaField
          name="description"
          label={tf('description')}
          defaultValue={value('description', d?.description)}
          maxLength={1000}
          rows={4}
          error={error('description')}
        />
        <TextField
          name="tags"
          label={tf('tags')}
          hint={t('admin.editor.hints.tags')}
          defaultValue={value('tags', d?.tags.join(', '))}
          error={tagsError}
        />
      </Section>
      {!d && (
        // Novo documento: o PDF pode ser escolhido já (fica na versão 1).
        <Section id="sec-ficheiro" title={t('admin.editor.files.title')}>
          <TextField
            name="file"
            id="ficheiro-novo"
            type="file"
            accept="application/pdf,.pdf"
            label={t('admin.editor.files.label', { max: DOCUMENT_MAX_MB })}
            hint={t('admin.editor.files.optionalHint')}
            className="py-2 file:mr-3 file:rounded-md file:border-0 file:bg-canvas-subtle file:px-3 file:py-1 file:text-body-sm file:text-fg"
            error={error('file')}
          />
        </Section>
      )}
      <SaveBar
        mode={d ? 'edit' : 'create'}
        slug={value('slug', d?.slug)}
        slugLocked={Boolean(d?.publishedAt)}
        error={error}
        busy={busy}
      />
    </form>
  );
}

/** Registar uma nova versão do documento (o ficheiro carrega-se depois, no painel dos ficheiros). */
export function NewVersionForm({
  document: d,
  action,
  hidden,
}: {
  document: Doc;
  action: EditorAction;
  hidden?: Record<string, string> | undefined;
}) {
  const t = useTranslations('admin.editor.newVersion');
  const [state, formAction] = useActionState(action, {} as EditorState);
  const { error, general } = useEditor(state);
  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-3">
      <HiddenFields fields={hidden} />
      <input type="hidden" name="id" value={d.id} />
      <input type="hidden" name="version" value={d.version} />
      <EditorError message={general} />
      <p className="text-body-sm text-fg-muted">{t('intro')}</p>
      <TextField
        name="changeNote"
        id="nova-versao-nota"
        label={t('note')}
        maxLength={500}
        required
        error={error('changeNote')}
      />
      <p className="text-caption text-fg-muted">{t('fileSoon')}</p>
      <div>
        <SubmitButton
          variant="secondary"
          label={t('submit', { n: d.currentVersion + 1 })}
          pending={t('pending')}
        />
      </div>
    </form>
  );
}
