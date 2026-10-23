'use client';

import { DOCUMENT_CATEGORIES, type CmsDocument } from '@republica/validation';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import {
  createDocumentAction,
  newDocumentVersionAction,
  updateDocumentAction,
} from '@/lib/cms/actions';
import { DOCUMENT_MAX_MB, type EditorState } from '@/lib/cms/form';
import { EditorError, SaveBar, Section, useEditor } from './shared';

type Doc = CmsDocument & { version: number };

/** Criar ou editar os dados de um documento. */
export function DocumentForm({
  document: d,
  initialFields,
}: {
  document: Doc | null;
  initialFields?: Record<string, string>;
}) {
  const t = useTranslations();
  const tf = useTranslations('admin.editor.fields');
  const [state, formAction] = useActionState(
    d ? updateDocumentAction : createDocumentAction,
    {} as EditorState,
  );
  const { error, value, general } = useEditor(state, initialFields);
  // Erros de uma etiqueta concreta ("tags.2") mostram-se no campo único das etiquetas.
  const tagsError =
    error('tags') ??
    (Object.keys(state.fields ?? {}).some((k) => k.startsWith('tags.'))
      ? t('admin.editor.errors.invalid')
      : undefined);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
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
      />
    </form>
  );
}

/** Registar uma nova versão do documento (o ficheiro chega na entrega seguinte). */
export function NewVersionForm({ document: d }: { document: Doc }) {
  const t = useTranslations('admin.editor.newVersion');
  const [state, formAction] = useActionState(newDocumentVersionAction, {} as EditorState);
  const { error, general } = useEditor(state);
  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-3">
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
