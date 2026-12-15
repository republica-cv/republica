import 'server-only';
import { routing } from '@/i18n/routing';
import { verifyPath } from './paths';
import { getAuth, getMe } from './server';

/**
 * Depois de entrar (password ou Google): segundo fator, ativação obrigatória do MFA, ou o
 * destino pedido.
 */
export async function afterSignIn(next: string): Promise<string> {
  const auth = await getAuth();
  const status = await auth.mfaStatus();
  if (status.ok && status.data.current === 'aal1' && status.data.next === 'aal2') {
    return verifyPath(next);
  }
  const me = await getMe(routing.defaultLocale);
  if (me?.mfa.required && status.ok && status.data.factors.length === 0) {
    return '/perfil/seguranca';
  }
  return next;
}
