'use client';

import { pdfProblem } from '@republica/management/form';
import { FormMessage, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import { ORGANIZATION_KINDS } from '@republica/validation';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useRef, useState, type FormEvent } from 'react';
import type { ConsoleAction, ConsoleFormState } from '@/lib/console/state';

type Ticket = { uploadId: string; url: string; contentType: string };

const PROBLEM: Record<'fileTooLarge' | 'notPdf', string> = {
  fileTooLarge: 'too_large',
  notPdf: 'not_pdf',
};

/**
 * «Registar uma organização» (3B.4b). Ao enviar, o navegador manda primeiro o comprovativo
 * diretamente para o armazenamento privado (ligação assinada) e só depois o pedido, com o
 * `uploadId`: o ficheiro nunca passa pelo servidor do painel. Se o pedido voltar com erros,
 * o formulário mantém o que foi escrito e o comprovativo já enviado.
 */
export function RegisterForm({
  action,
  prepareUpload,
}: {
  action: ConsoleAction;
  prepareUpload: (sizeBytes: number) => Promise<Ticket | ConsoleFormState>;
}) {
  const t = useTranslations('console');
  const [state, formAction, pending] = useActionState(action, {} as ConsoleFormState);
  const [local, setLocal] = useState<ConsoleFormState | null>(null);
  const [uploading, setUploading] = useState(false);
  // O último comprovativo enviado: um novo envio só quando o ficheiro muda.
  const sent = useRef<{ file: File; uploadId: string } | null>(null);
  const shown = local ?? state;

  const message = (key: string | undefined) =>
    key && t.has(`errors.${key}`) ? t(`errors.${key}`) : undefined;
  const error = (field: string) => message(shown.fields?.[field]);

  async function upload(file: File): Promise<string | ConsoleFormState> {
    if (sent.current?.file === file) return sent.current.uploadId;
    const problem = await pdfProblem(file);
    if (problem) return { error: 'form', fields: { proof: PROBLEM[problem] } };
    const ticket = await prepareUpload(file.size);
    if (!('uploadId' in ticket)) return ticket;
    try {
      const res = await fetch(ticket.url, {
        method: 'PUT',
        headers: { 'Content-Type': ticket.contentType },
        body: file,
      });
      if (!res.ok) return { error: 'form', fields: { proof: 'uploadFailed' } };
    } catch {
      // Sem rede ou ligação cortada a meio.
      return { error: 'form', fields: { proof: 'uploadFailed' } };
    }
    sent.current = { file, uploadId: ticket.uploadId };
    return ticket.uploadId;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setLocal(null);
    const file = data.get('proof');
    data.delete('proof');
    if (!(file instanceof File) || file.size === 0) {
      setLocal({ error: 'form', fields: { proof: 'fileRequired' } });
      return;
    }
    setUploading(true);
    const uploaded = await upload(file).finally(() => setUploading(false));
    if (typeof uploaded !== 'string') {
      setLocal(uploaded);
      return;
    }
    data.set('proofUploadId', uploaded);
    // Sem reposição automática do formulário: o que foi escrito fica, mesmo com erros.
    startTransition(() => formAction(data));
  }

  const section = 'flex flex-col gap-4 rounded-lg border border-line bg-card p-5';
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {shown.error && <FormMessage tone="error">{message(shown.error)}</FormMessage>}

      <section aria-labelledby="sec-organizacao" className={section}>
        <h2 id="sec-organizacao" className="font-heading text-h5 text-fg">
          {t('register.sections.identity')}
        </h2>
        <fieldset
          className="flex flex-col gap-2"
          aria-describedby={error('kind') ? 'tipo-erro' : undefined}
        >
          <legend className="text-body-sm font-semibold text-fg">
            {t('register.fields.kind')}
          </legend>
          <div className="flex flex-wrap gap-3">
            {ORGANIZATION_KINDS.map((kind) => (
              <label
                key={kind}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line px-3 text-body-sm text-fg has-checked:border-fg"
              >
                <input
                  type="radio"
                  name="kind"
                  value={kind}
                  defaultChecked={kind === 'party'}
                  className="size-5"
                />
                {t(`register.fields.${kind}`)}
              </label>
            ))}
          </div>
          {error('kind') && (
            <p id="tipo-erro" className="text-caption font-semibold text-negative">
              {error('kind')}
            </p>
          )}
        </fieldset>
        <TextField
          name="name"
          label={t('register.fields.name')}
          hint={t('register.fields.nameHint')}
          maxLength={120}
          required
          autoComplete="organization"
          error={error('name')}
        />
        <TextField
          name="acronym"
          label={t('register.fields.acronym')}
          maxLength={20}
          autoComplete="off"
          error={error('acronym')}
        />
        <TextAreaField
          name="description"
          label={t('register.fields.description')}
          maxLength={2000}
          rows={4}
          error={error('description')}
        />
      </section>

      <section aria-labelledby="sec-contactos" className={section}>
        <h2 id="sec-contactos" className="font-heading text-h5 text-fg">
          {t('register.sections.contacts')}
        </h2>
        <TextField
          name="contactEmail"
          type="email"
          label={t('register.fields.contactEmail')}
          hint={t('register.fields.contactEmailHint')}
          maxLength={200}
          required
          autoComplete="off"
          error={error('contactEmail')}
        />
        <TextField
          name="website"
          type="url"
          label={t('register.fields.website')}
          hint={t('register.fields.websiteHint')}
          maxLength={300}
          autoComplete="url"
          error={error('website')}
        />
      </section>

      <section aria-labelledby="sec-registo" className={section}>
        <h2 id="sec-registo" className="font-heading text-h5 text-fg">
          {t('register.sections.registration')}
        </h2>
        <TextField
          name="registrationRef"
          label={t('register.fields.registrationRef')}
          hint={t('register.fields.registrationRefHint')}
          maxLength={300}
          required
          autoComplete="off"
          error={error('registrationRef')}
        />
        <TextField
          name="proof"
          type="file"
          accept="application/pdf"
          label={t('register.fields.proof')}
          hint={t('register.fields.proofHint')}
          required
          className="py-2"
          error={error('proof')}
        />
        <noscript>
          <p className="text-body-sm text-negative">{t('register.noscript')}</p>
        </noscript>
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-body-sm text-fg">
            <input
              type="checkbox"
              name="declaration"
              required
              className="mt-0.5 size-6 shrink-0"
              aria-describedby={error('declaration') ? 'declaracao-erro' : undefined}
              aria-invalid={error('declaration') ? true : undefined}
            />
            {t('register.fields.declaration')}
          </label>
          {error('declaration') && (
            <p id="declaracao-erro" className="text-caption font-semibold text-negative">
              {error('declaration')}
            </p>
          )}
        </div>
      </section>

      <div>
        <SubmitButton
          label={t('register.submit')}
          pending={t('register.submitting')}
          busy={uploading || pending}
        />
      </div>
    </form>
  );
}
