'use server';

import type { TotpEnrollment } from '@republica/auth/gateway';
import {
  newPasswordFormSchema,
  passwordResetRequestSchema,
  signInSchema,
  totpCodeSchema,
} from '@republica/validation';
import { ApiClientError } from '@republica/api-client';
import { hasLocale } from 'next-intl';
import { cookies } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { SESSION_HINT_COOKIE, SESSION_HINT_OPTIONS } from './cookies';
import { DEFAULT_AFTER_SIGN_IN, safeNext } from './paths';
import { afterSignIn } from './after-sign-in';
import { authedApi, getAuth } from './server';
import { serverApi } from '../api';

/**
 * Server Actions de autenticação. Correm só no servidor (o Next verifica a origem
 * do pedido: proteção CSRF). Os erros são chaves de tradução, nunca texto do fornecedor.
 */

export interface FormState {
  /** Chave em `auth.errors.*`. */
  error?: string | undefined;
  fields?: Record<string, string> | undefined;
  done?: boolean | undefined;
}

export interface EnrollState extends FormState {
  enrollment?: TotpEnrollment | undefined;
}

/** Termina a sessão neste dispositivo (tokens e sinal da interface). */
async function endSession() {
  await (await getAuth()).signOut();
  (await cookies()).delete(SESSION_HINT_COOKIE);
}

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
};

function localeOf(form: FormData) {
  const value = text(form, 'locale');
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

// ───────────────────────── Login ─────────────────────────

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form);
  const next = safeNext(text(form, 'next'));
  const parsed = signInSchema.safeParse({
    email: text(form, 'email'),
    password: text(form, 'password'),
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      fields[field] = field === 'email' ? 'invalidEmail' : 'required';
    }
    return { fields };
  }

  const auth = await getAuth();
  const result = await auth.signInWithPassword(parsed.data.email, parsed.data.password);
  if (!result.ok) return { error: result.error };
  (await cookies()).set(SESSION_HINT_COOKIE, '1', SESSION_HINT_OPTIONS);

  const target = await afterSignIn(next);
  return redirect({ href: target, locale });
}

export async function verifyTotpAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form);
  const next = safeNext(text(form, 'next'));
  const code = totpCodeSchema.safeParse(text(form, 'code'));
  if (!code.success) return { fields: { code: 'codeFormat' } };

  const auth = await getAuth();
  const status = await auth.mfaStatus();
  if (!status.ok) return { error: status.error };
  const factor = status.data.factors[0];
  if (!factor) return { error: 'NO_SESSION' };
  const result = await auth.verifyTotp(factor.id, code.data);
  if (!result.ok) return { error: result.error };
  return redirect({ href: next, locale });
}

export async function signOutAction(form: FormData) {
  const locale = localeOf(form);
  await endSession();
  redirect({ href: '/', locale });
}

// ───────────────────────── Conta nova (ADR-016) ─────────────────────────

/**
 * Confirma o email com o token da ligação (só quando a pessoa carrega no botão: os
 * antivírus de email que abrem ligações não gastam o token). Abre a sessão e segue para
 * a escolha da password.
 */
export async function confirmEmailAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form);
  const token = text(form, 'token').trim();
  if (!token || token.length > 512) return { error: 'invalid' };
  const result = await (await getAuth()).confirmEmail(token);
  if (!result.ok) {
    return {
      error:
        result.error === 'RATE_LIMITED' || result.error === 'UNAVAILABLE'
          ? result.error
          : 'invalid',
    };
  }
  (await cookies()).set(SESSION_HINT_COOKIE, '1', SESSION_HINT_OPTIONS);
  return redirect({ href: '/conta/nova-password?nova=1', locale });
}

// ───────────────────────── Recuperar password ─────────────────────────

export async function requestPasswordResetAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form);
  const parsed = passwordResetRequestSchema.safeParse({ email: text(form, 'email') });
  if (!parsed.success) return { fields: { email: 'invalidEmail' } };
  // O email sai da nossa API (como o do registo): resposta igual exista ou não a conta.
  try {
    await serverApi(locale).auth.passwordReset({
      email: parsed.data.email,
      locale: locale === 'en' ? 'en' : 'pt-PT',
    });
    return { done: true };
  } catch (e) {
    return {
      error:
        e instanceof ApiClientError && e.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'UNAVAILABLE',
    };
  }
}

/** A ligação do email de recuperação: só o botão gasta o token (uso único). */
export async function recoverWithLinkAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form);
  const token = text(form, 'token').trim();
  if (!token || token.length > 512) return { error: 'invalid' };
  const auth = await getAuth();
  if (!auth.signInWithLinkToken) return { error: 'UNAVAILABLE' };
  const result = await auth.signInWithLinkToken(token);
  if (!result.ok) {
    return {
      error:
        result.error === 'RATE_LIMITED' || result.error === 'UNAVAILABLE'
          ? result.error
          : 'invalid',
    };
  }
  (await cookies()).set(SESSION_HINT_COOKIE, '1', SESSION_HINT_OPTIONS);
  return redirect({ href: '/conta/nova-password', locale });
}

export async function updatePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form);
  const parsed = newPasswordFormSchema.safeParse({
    password: text(form, 'password'),
    confirm: text(form, 'confirm'),
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      fields[field] =
        field === 'confirm'
          ? 'mismatch'
          : issue.code === 'too_big'
            ? 'passwordTooLong'
            : 'passwordTooShort';
    }
    return { fields };
  }

  const auth = await getAuth();
  const result = await auth.updatePassword(parsed.data.password);
  if (!result.ok) return { error: result.error };
  // Nova entrada com a nova password (e segundo fator, se existir).
  await endSession();
  const created = text(form, 'nova') === '1';
  return redirect({ href: created ? '/entrar?criada=1' : '/entrar?alterada=1', locale });
}

// ───────────────────────── MFA ─────────────────────────

export async function startMfaEnrollAction(_: EnrollState, form: FormData): Promise<EnrollState> {
  void form;
  const result = await (await getAuth()).enrollTotp();
  return result.ok ? { enrollment: result.data } : { error: result.error };
}

export async function confirmMfaEnrollAction(
  state: EnrollState,
  form: FormData,
): Promise<EnrollState> {
  const locale = localeOf(form);
  const factorId = text(form, 'factorId');
  const code = totpCodeSchema.safeParse(text(form, 'code'));
  if (!code.success) return { ...state, error: undefined, fields: { code: 'codeFormat' } };
  if (!factorId) return { error: 'NO_SESSION' };

  const result = await (await getAuth()).verifyTotp(factorId, code.data);
  if (!result.ok) return { ...state, fields: undefined, error: result.error };
  return redirect({ href: '/perfil/seguranca?ativada=1', locale });
}

// ───────────────────────── Sessões ─────────────────────────

export async function revokeSessionAction(form: FormData) {
  const locale = localeOf(form);
  const id = text(form, 'id');
  const current = text(form, 'current') === 'true';
  try {
    await (await authedApi(locale)).me.sessions.revoke(id);
  } catch {
    // A lista é recarregada a seguir e mostra o estado real.
  }
  if (current) {
    await endSession();
    redirect({ href: '/', locale });
  }
  redirect({ href: DEFAULT_AFTER_SIGN_IN, locale });
}

export async function revokeOtherSessionsAction(form: FormData) {
  const locale = localeOf(form);
  try {
    await (await authedApi(locale)).me.sessions.revokeOthers();
  } catch {
    // Idem.
  }
  redirect({ href: DEFAULT_AFTER_SIGN_IN, locale });
}
