'use client';

import { PASSWORD_MAX, PASSWORD_MIN } from '@republica/validation/constants';
import { useLocale, useTranslations } from 'next-intl';
import { useActionState } from 'react';
import {
  requestPasswordResetAction,
  signInAction,
  updatePasswordAction,
  verifyTotpAction,
  type FormState,
} from '@/lib/auth/actions';
import { FormMessage, SubmitButton, TextField, useAuthError } from './fields';

const initial: FormState = {};

/** Campos escondidos comuns: idioma (para o redirecionamento) e destino. */
function Hidden({ next }: { next?: string }) {
  const locale = useLocale();
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
    </>
  );
}

export function SignInForm({ next }: { next: string }) {
  const t = useTranslations('auth');
  const error = useAuthError();
  const [state, action] = useActionState(signInAction, initial);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Hidden next={next} />
      {state.error && <FormMessage tone="error">{error(state.error) ?? ''}</FormMessage>}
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

export function VerifyForm({ next }: { next: string }) {
  const t = useTranslations('auth');
  const error = useAuthError();
  const [state, action] = useActionState(verifyTotpAction, initial);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Hidden next={next} />
      {state.error && <FormMessage tone="error">{error(state.error) ?? ''}</FormMessage>}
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

export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const error = useAuthError();
  const [state, action] = useActionState(requestPasswordResetAction, initial);
  if (state.done) return <FormMessage tone="success">{t('forgot.sent')}</FormMessage>;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Hidden />
      {state.error && <FormMessage tone="error">{error(state.error) ?? ''}</FormMessage>}
      <TextField
        name="email"
        type="email"
        label={t('fields.email')}
        autoComplete="email"
        required
        error={error(state.fields?.email)}
      />
      <SubmitButton label={t('forgot.submit')} pending={t('forgot.pending')} />
    </form>
  );
}

export function NewPasswordForm() {
  const t = useTranslations('auth');
  const error = useAuthError();
  const [state, action] = useActionState(updatePasswordAction, initial);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Hidden />
      {state.error && <FormMessage tone="error">{error(state.error) ?? ''}</FormMessage>}
      <TextField
        name="password"
        type="password"
        label={t('fields.newPassword')}
        hint={t('newPassword.hint', { min: PASSWORD_MIN })}
        autoComplete="new-password"
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        required
        error={error(state.fields?.password)}
      />
      <TextField
        name="confirm"
        type="password"
        label={t('fields.confirmPassword')}
        autoComplete="new-password"
        maxLength={PASSWORD_MAX}
        required
        error={error(state.fields?.confirm)}
      />
      <SubmitButton label={t('newPassword.submit')} pending={t('newPassword.pending')} />
    </form>
  );
}
