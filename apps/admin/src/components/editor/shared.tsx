'use client';

import { FormMessage, SubmitButton, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { EditorState } from '@/lib/cms/form';

/** Erros do editor: geral (topo) e por campo, a partir do estado da ação ou do URL. */
export function useEditor(state: EditorState, initialFields: Record<string, string> = {}) {
  const t = useTranslations('admin.editor.errors');
  const fields = state.fields ?? initialFields;
  const error = (field: string) => {
    const key = fields[field];
    return key && t.has(key) ? t(key) : undefined;
  };
  /** Valor a mostrar: o que foi enviado (se houve erro) ou o valor guardado. */
  const value = (field: string, saved: string | number | null | undefined) =>
    state.values?.[field] ?? (saved === null || saved === undefined ? '' : String(saved));
  const general = state.error && t.has(state.error) ? t(state.error) : undefined;
  return { error, value, general };
}

export function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
    >
      <header className="flex flex-col gap-1">
        <h2 id={id} className="font-heading text-h5 text-fg">
          {title}
        </h2>
        {hint && <p className="text-caption text-fg-muted">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

/** Mensagem geral do formulário (erro anunciado). */
export function EditorError({ message }: { message: string | undefined }) {
  return message ? <FormMessage tone="error">{message}</FormMessage> : null;
}

/** Slug (só antes da publicação), nota da alteração e botão de guardar. */
export function SaveBar({
  mode,
  slug,
  slugLocked,
  error,
  busy = false,
}: {
  mode: 'create' | 'edit';
  slug: string;
  slugLocked: boolean;
  error: (field: string) => string | undefined;
  /** Ocupado fora da ação do formulário (ex.: envio direto do PDF). */
  busy?: boolean;
}) {
  const t = useTranslations('admin.editor');
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5">
      {slugLocked ? (
        <p className="text-caption text-fg-muted">
          {t('slug')}: <code>{slug}</code> — {t('slugLocked')}
        </p>
      ) : (
        <TextField
          name="slug"
          label={t('slug')}
          hint={t('slugHint')}
          defaultValue={slug}
          maxLength={120}
          autoComplete="off"
          error={error('slug')}
        />
      )}
      {mode === 'edit' && (
        <TextField
          name="changeNote"
          label={t('changeNote')}
          hint={t('changeNoteHint')}
          maxLength={500}
          autoComplete="off"
          error={error('changeNote')}
        />
      )}
      <div>
        <SubmitButton
          label={mode === 'create' ? t('create') : t('save')}
          pending={mode === 'create' ? t('creating') : t('saving')}
          busy={busy}
        />
      </div>
    </div>
  );
}
