'use server';

import { ApiClientError } from '@republica/api-client';
import { googleSignUpSchema, type GoogleAuthResponse } from '@republica/validation';
import { hasLocale } from 'next-intl';
import { cookies } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { afterSignIn } from './after-sign-in';
import {
  failureOf,
  GOOGLE_SIGNUP_COOKIE,
  googleApi,
  openSession,
  readJsonCookie,
  SIGNUP_COOKIE_OPTIONS,
  type GoogleSignup,
} from './google';

export interface GoogleSignUpState {
  /** Chave em `auth.errors.*`. */
  error?: string | undefined;
  fields?: Record<string, string> | undefined;
}

/**
 * Conta nova com Google (ADR-017): a pessoa aceitou os termos. A API cria a conta (as
 * mesmas regras do registo) e devolve o token com que a web abre a sessão.
 */
export async function completeGoogleSignUpAction(
  _: GoogleSignUpState,
  form: FormData,
): Promise<GoogleSignUpState> {
  const localeValue = form.get('locale');
  const locale = hasLocale(routing.locales, localeValue) ? localeValue : routing.defaultLocale;
  const store = await cookies();
  const signup = readJsonCookie<GoogleSignup>(store.get(GOOGLE_SIGNUP_COOKIE)?.value);
  const expired = () => {
    store.set(GOOGLE_SIGNUP_COOKIE, '', { ...SIGNUP_COOKIE_OPTIONS, maxAge: 0 });
    return redirect({ href: '/entrar?google=expirou', locale });
  };
  if (!signup) return expired();

  const displayName = form.get('displayName');
  const parsed = googleSignUpSchema.safeParse({
    ticket: signup.ticket,
    displayName: typeof displayName === 'string' ? displayName : '',
    locale: locale === 'en' ? 'en' : 'pt-PT',
    acceptTerms: form.get('acceptTerms') === 'on',
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      if (field === 'displayName') fields.displayName = 'displayNameInvalid';
      if (field === 'acceptTerms') fields.acceptTerms = 'termsRequired';
    }
    return { fields };
  }

  let result: GoogleAuthResponse;
  try {
    result = await googleApi(locale).googleSignUp(parsed.data);
  } catch (e) {
    if (failureOf(e) === 'expirou') return expired();
    if (e instanceof ApiClientError && e.code === 'RATE_LIMITED') return { error: 'RATE_LIMITED' };
    return { error: 'UNAVAILABLE' };
  }
  if (result.status !== 'signed_in' || !(await openSession(result))) {
    return { error: 'UNAVAILABLE' };
  }
  store.set(GOOGLE_SIGNUP_COOKIE, '', { ...SIGNUP_COOKIE_OPTIONS, maxAge: 0 });
  return redirect({ href: await afterSignIn(signup.next), locale });
}
