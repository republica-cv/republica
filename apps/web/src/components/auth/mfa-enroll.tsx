'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { confirmMfaEnrollAction, startMfaEnrollAction, type EnrollState } from '@/lib/auth/actions';
import { FormMessage, SubmitButton, TextField, useAuthError } from './fields';

const initial: EnrollState = {};

/**
 * Ativação do TOTP em dois passos: gerar o código QR e confirmar com um código.
 * O segredo só existe na memória desta página até ser confirmado.
 */
export function MfaEnroll() {
  const t = useTranslations('mfaSetup');
  const tAuth = useTranslations('auth');
  const locale = useLocale();
  const error = useAuthError();
  const [started, start] = useActionState(startMfaEnrollAction, initial);
  const [confirmed, confirm] = useActionState(confirmMfaEnrollAction, initial);
  const enrollment = started.enrollment;

  if (!enrollment) {
    return (
      <form action={start} className="flex flex-col gap-4">
        {started.error && <FormMessage tone="error">{error(started.error) ?? ''}</FormMessage>}
        <SubmitButton label={t('start')} pending={t('pending')} />
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        <p className="text-body text-fg">{t('step1')}</p>
        {/* SVG gerado pelo fornecedor de autenticação (data URI), nunca um URL externo. */}
        <img
          src={enrollment.qrCode}
          alt={t('qrAlt')}
          width={192}
          height={192}
          className="rounded-md bg-white p-2"
        />
        <p className="text-body-sm text-fg-muted">{t('secret')}</p>
        <code className="self-start rounded-md bg-canvas-subtle px-3 py-2 font-mono text-body-sm break-all text-fg">
          {enrollment.secret}
        </code>
      </section>
      <form action={confirm} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="factorId" value={enrollment.factorId} />
        <p className="text-body text-fg">{t('step2')}</p>
        {confirmed.error && <FormMessage tone="error">{error(confirmed.error) ?? ''}</FormMessage>}
        <TextField
          name="code"
          label={tAuth('fields.code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={7}
          required
          error={error(confirmed.fields?.code)}
        />
        <SubmitButton label={t('verify')} pending={t('verifying')} />
      </form>
    </div>
  );
}
