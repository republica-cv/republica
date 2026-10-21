'use server';

import type { TotpEnrollment } from '@republica/auth/gateway';
import { signInSchema, totpCodeSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { safeNext, verifyPath } from './paths';
import { getAuth, getMe } from './server';

/**
 * Server Actions de autenticação do painel (o Next verifica a origem: CSRF).
 * Erros são chaves de `auth.errors.*`, nunca texto do fornecedor.
 */

export interface FormState {
  error?: string | undefined;
  fields?: Record<string, string> | undefined;
}

export interface EnrollState extends FormState {
  enrollment?: TotpEnrollment | undefined;
}

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
};

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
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

  const status = await auth.mfaStatus();
  if (status.ok && status.data.current === 'aal1' && status.data.next === 'aal2') {
    redirect(verifyPath(next));
  }
  const me = await getMe();
  if (me?.mfa.required && status.ok && status.data.factors.length === 0) redirect('/seguranca');
  redirect(next);
}

export async function verifyTotpAction(_: FormState, form: FormData): Promise<FormState> {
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
  redirect(next);
}

export async function signOutAction() {
  await (await getAuth()).signOut();
  redirect('/entrar');
}

export async function startMfaEnrollAction(_: EnrollState): Promise<EnrollState> {
  const result = await (await getAuth()).enrollTotp();
  return result.ok ? { enrollment: result.data } : { error: result.error };
}

export async function confirmMfaEnrollAction(
  state: EnrollState,
  form: FormData,
): Promise<EnrollState> {
  const factorId = text(form, 'factorId');
  const code = totpCodeSchema.safeParse(text(form, 'code'));
  if (!code.success) return { ...state, error: undefined, fields: { code: 'codeFormat' } };
  if (!factorId) return { error: 'NO_SESSION' };
  const result = await (await getAuth()).verifyTotp(factorId, code.data);
  if (!result.ok) return { ...state, fields: undefined, error: result.error };
  redirect('/');
}
