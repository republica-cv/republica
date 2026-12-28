'use client';

import { FormMessage, SubmitButton, TextField } from '@republica/ui';
import { PASSWORD_MAX, PASSWORD_MIN } from '@republica/validation/constants';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type {
  AuthAction,
  ConfirmEnrollAction,
  EnrollState,
  FormState,
  StartEnrollAction,
} from '../auth-state';

/** Traduz uma chave de `auth.errors.*` (mesmas mensagens do site). */
function useAuthError() {
  const t = useTranslations('auth.errors');
  return (key: string | undefined) =>
    key && t.has(key) ? t(key, { min: PASSWORD_MIN, max: PASSWORD_MAX }) : undefined;
}

const initial: FormState = {};

export function SignInForm({ next, action: signIn }: { next: string; action: AuthAction }) {
  const t = useTranslations('auth');
  const error = useAuthError();
  const [state, action] = useActionState(signIn, initial);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <FormMessage tone="error">{error(state.error)}</FormMessage>}
      <TextField
        name="email"
        type="email"
        label={t('fields.email')}
        autoComplete="username"
        required
        error={error(state.fields?.email)}
      />
      <TextField
        name="password"
        type="password"
        label={t('fields.password')}
        autoComplete="current-password"
        required
        maxLength={PASSWORD_MAX}
        error={error(state.fields?.password)}
      />
      <SubmitButton label={t('signIn.submit')} pending={t('signIn.pending')} />
    </form>
  );
}

export function VerifyForm({ next, action: verify }: { next: string; action: AuthAction }) {
  const t = useTranslations('auth');
  const error = useAuthError();
  const [state, action] = useActionState(verify, initial);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <FormMessage tone="error">{error(state.error)}</FormMessage>}
      <TextField
        name="code"
        label={t('fields.code')}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        error={error(state.fields?.code)}
      />
      <SubmitButton label={t('verify.submit')} pending={t('verify.pending')} />
    </form>
  );
}

/** Ativação do TOTP: código QR e confirmação com o primeiro código. */
export function MfaEnroll({
  startAction,
  confirmAction,
}: {
  startAction: StartEnrollAction;
  confirmAction: ConfirmEnrollAction;
}) {
  const t = useTranslations('mfaSetup');
  const tAuth = useTranslations('auth');
  const error = useAuthError();
  const [started, start] = useActionState(startAction, {} as EnrollState);
  const [confirmed, confirm] = useActionState(confirmAction, {} as EnrollState);
  const enrollment = started.enrollment;

  if (!enrollment) {
    return (
      <form action={start} className="flex flex-col gap-4">
        {started.error && <FormMessage tone="error">{error(started.error)}</FormMessage>}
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
        <input type="hidden" name="factorId" value={enrollment.factorId} />
        <p className="text-body text-fg">{t('step2')}</p>
        {confirmed.error && <FormMessage tone="error">{error(confirmed.error)}</FormMessage>}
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
