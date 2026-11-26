'use client';

import { Button, FormMessage } from '@republica/ui';
import { REPORT_CATEGORIES } from '@republica/validation';
import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { reportAction } from '@/lib/comments/actions';

const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg aria-invalid:border-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';
const linkButton =
  'inline-flex min-h-11 items-center text-body-sm font-semibold text-link underline underline-offset-2';

/** O que se denuncia: um comentário, um debate ou um grupo da Ágora (2.8). */
export type ReportTarget = { commentId: string } | { debateId: string } | { groupId: string };

/** Denunciar: motivo (categoria) e nota opcional. Quem denuncia nunca é mostrado. */
export function ReportForm({
  target,
  title,
  onDone,
}: {
  target: ReportTarget;
  title: string;
  onDone: () => void;
}) {
  const t = useTranslations('comments');
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const category = String(data.get('category') ?? '');
    if (!category) return setError('category');
    setSending(true);
    const note = String(data.get('note') ?? '').trim();
    const result = await reportAction({ ...target, category, ...(note && { note }) });
    setSending(false);
    if (!result.ok) return setError(result.error);
    onDone();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-body-sm font-semibold text-fg">{title}</legend>
        {REPORT_CATEGORIES.map((c) => (
          <label key={c} className="flex min-h-11 items-center gap-2 text-body-sm text-fg">
            <input type="radio" name="category" value={c} className="size-5 accent-primary" />
            {t(`categories.${c}`)}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-nota`} className="text-body-sm font-semibold text-fg">
        {t('reportNote')}
      </label>
      <textarea id={`${id}-nota`} name="note" rows={2} maxLength={500} className={fieldClass} />
      {error && <FormMessage tone="error">{t(`errors.${error}`, { max: 0 })}</FormMessage>}
      <div>
        <Button type="submit" size="sm" variant="secondary" loading={sending}>
          {t('reportSend')}
        </Button>
      </div>
    </form>
  );
}

/** "Denunciar" que abre o formulário; depois de enviar, fica só o agradecimento. */
export function ReportDetails({
  target,
  label,
  title,
}: {
  target: ReportTarget;
  label: string;
  title: string;
}) {
  const t = useTranslations('comments');
  const [reported, setReported] = useState(false);
  if (reported) return <FormMessage tone="success">{t('reported')}</FormMessage>;
  return (
    <details>
      <summary className={`${linkButton} cursor-pointer`}>{label}</summary>
      <div className="py-2">
        <ReportForm target={target} title={title} onDone={() => setReported(true)} />
      </div>
    </details>
  );
}
