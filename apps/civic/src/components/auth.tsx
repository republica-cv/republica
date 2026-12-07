'use client';

import { FormMessage, SubmitButton, TextField } from '@republica/ui';
import { PASSWORD_MAX, PASSWORD_MIN } from '@republica/validation/constants';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { signInAction, verifyTotpAction, type FormState } from '@/lib/auth/actions';

/** Traduz uma chave de `auth.errors.*` (mesmas mensagens do site). */
function useAuthError() {
  const t = useTranslations('auth.errors');
  return (key: string | undefined) =>
    key && t.has(key) ? t(key, { min: PASSWORD_MIN, max: PASSWORD_MAX }) : undefined;
}

const initial: FormState = {};

export function SignInForm({ next }: { next: string }) {
  const t = useTranslations('auth');
  const error = useAuthError();
  const [state, action] = useActionState(signInAction, initial);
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

export function VerifyForm({ next }: { next: string }) {
  const t = useTranslations('auth');
  const error = useAuthError();
  const [state, action] = useActionState(verifyTotpAction, initial);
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
