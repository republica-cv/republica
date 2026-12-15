'use client';

import { SubmitButton } from '@republica/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useActionState, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { completeGoogleSignUpAction, type GoogleSignUpState } from '@/lib/auth/google-actions';
import { FormMessage, TextField, useAuthError } from './fields';

const initial: GoogleSignUpState = {};

/**
 * Conta nova com Google (ADR-017): nome (vem da Google, pode mudar-se) e aceitação dos
 * termos. O email é o da conta Google e não se altera aqui.
 */
export function GoogleSignUpForm({ email, displayName }: { email: string; displayName: string }) {
  const t = useTranslations('auth');
  const error = useAuthError();
  const locale = useLocale();
  const [state, action] = useActionState(completeGoogleSignUpAction, initial);
  const fields = state.fields ?? {};
  const legalLink = (href: '/termos' | '/privacidade') =>
    function LegalLink(chunks: ReactNode) {
      return (
        <Link
          href={href}
          target="_blank"
          rel="noopener"
          className="font-semibold text-link underline underline-offset-2"
        >
          {chunks}
        </Link>
      );
    };

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {state.error && <FormMessage tone="error">{error(state.error) ?? ''}</FormMessage>}
      <div className="flex flex-col gap-1">
        <p className="text-body-sm font-semibold text-fg">{t('fields.email')}</p>
        <p className="text-body text-fg">{email}</p>
        <p className="text-caption text-fg-muted">{t('google.emailNote')}</p>
      </div>
      <TextField
        name="displayName"
        label={t('fields.displayName')}
        hint={t('register.displayNameHint')}
        autoComplete="nickname"
        maxLength={120}
        defaultValue={displayName}
        required
        error={error(fields.displayName)}
      />
      <div className="flex flex-col gap-1">
        <div className="flex items-start gap-3">
          <input
            id="campo-acceptTerms"
            name="acceptTerms"
            type="checkbox"
            required
            aria-invalid={fields.acceptTerms ? true : undefined}
            aria-describedby={
              fields.acceptTerms
                ? 'campo-acceptTerms-dica campo-acceptTerms-erro'
                : 'campo-acceptTerms-dica'
            }
            className="mt-1 size-5 shrink-0 accent-primary"
          />
          <label htmlFor="campo-acceptTerms" className="text-body-sm text-fg">
            {t.rich('register.terms', {
              terms: legalLink('/termos'),
              privacy: legalLink('/privacidade'),
            })}
          </label>
        </div>
        <p id="campo-acceptTerms-dica" className="ml-8 text-caption text-fg-muted">
          {t('register.termsNote')}
        </p>
        {fields.acceptTerms && (
          <p id="campo-acceptTerms-erro" className="ml-8 text-caption font-semibold text-negative">
            {error(fields.acceptTerms)}
          </p>
        )}
      </div>
      <SubmitButton label={t('google.submit')} pending={t('google.submitting')} />
    </form>
  );
}
