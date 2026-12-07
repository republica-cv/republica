'use server';

import { signInSchema, totpCodeSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { safeNext, verifyPath } from './paths';
import { getAuth, getMe } from './server';

/**
 * Server Actions de autenticação do espaço cívico (o Next verifica a origem: CSRF).
 * Erros são chaves de `auth.errors.*`, nunca texto do fornecedor. Criar conta e
 * recuperar a password fazem-se no site.
 */

export interface FormState {
  error?: string | undefined;
  fields?: Record<string, string> | undefined;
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

  // Segundo fator, ativação obrigatória do MFA (no site) ou o destino pedido.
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
  redirect('/');
}
