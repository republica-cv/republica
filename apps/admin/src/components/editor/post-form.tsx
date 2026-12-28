'use client';

import { POST_TYPES, PROPOSAL_SECTORS, type CmsPost } from '@republica/validation';
import { SelectField, TextAreaField, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { createPostAction, updatePostAction } from '@/lib/cms/actions';
import type { EditorState } from '@republica/management/form';
import {
  EditorError,
  SaveBar,
  Section,
  useEditor,
} from '@republica/management/components/editor-shared';

/** Criar ou editar uma notícia ou um artigo (corpo em Markdown). */
export function PostForm({
  post,
  initialFields,
}: {
  post: CmsPost | null;
  initialFields?: Record<string, string>;
}) {
  const t = useTranslations();
  const tf = useTranslations('admin.editor.fields');
  const [state, formAction] = useActionState(
    post ? updatePostAction : createPostAction,
    {} as EditorState,
  );
  const { error, value, general } = useEditor(state, initialFields);
  const p = post;

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      {p && (
        <>
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="version" value={p.version} />
        </>
      )}
      <EditorError message={general} />

      <Section id="sec-identificacao" title={t('admin.editor.sections.identification')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="type"
            label={tf('type')}
            options={POST_TYPES.map((s) => ({ value: s, label: t(`admin.postType.${s}`) }))}
            defaultValue={value('type', p?.type ?? 'news')}
            error={error('type')}
          />
          <SelectField
            name="category"
            label={tf('category')}
            options={PROPOSAL_SECTORS.map((s) => ({ value: s, label: t(`proposals.sector.${s}`) }))}
            placeholder=""
            defaultValue={value('category', p?.category)}
            required
            error={error('category')}
          />
        </div>
        <TextField
          name="title"
          label={tf('title')}
          defaultValue={value('title', p?.title)}
          maxLength={200}
          required
          error={error('title')}
        />
        <TextAreaField
          name="excerpt"
          label={tf('excerpt')}
          defaultValue={value('excerpt', p?.excerpt)}
          maxLength={400}
          rows={3}
          error={error('excerpt')}
        />
        <TextField
          name="coverImageAlt"
          label={tf('coverImageAlt')}
          defaultValue={value('coverImageAlt', p?.coverImageAlt)}
          maxLength={300}
          error={error('coverImageAlt')}
        />
      </Section>

      <Section id="sec-conteudo" title={t('admin.editor.sections.content')}>
        <TextAreaField
          name="body"
          label={tf('body')}
          hint={t('admin.editor.hints.body')}
          defaultValue={value('body', p?.body)}
          maxLength={100000}
          rows={16}
          className="font-mono text-body-sm"
          error={error('body')}
        />
      </Section>

      <SaveBar
        mode={p ? 'edit' : 'create'}
        slug={value('slug', p?.slug)}
        slugLocked={Boolean(p?.publishedAt)}
        error={error}
      />
    </form>
  );
}
