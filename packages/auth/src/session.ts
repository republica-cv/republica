import type { AuthGateway } from './gateway';

/**
 * Estado da sessão nas apps (mobile, desktop), com o mesmo fluxo da web: login → código do
 * segundo fator (se a conta o tiver) → ativação obrigatória do MFA (se o papel o exigir) →
 * sessão aberta. Quem decide o acesso é sempre a API.
 */
export type SessionStatus =
  | 'loading'
  /** Esta versão da app não tem o login configurado. */
  | 'unavailable'
  | 'signedOut'
  /** Falta o código da aplicação autenticadora. */
  | 'needsCode'
  /** O papel exige verificação em dois passos e ainda não está ativa. */
  | 'needsEnroll'
  | 'signedIn'
  /** Não foi possível confirmar a sessão (ex.: sem rede). */
  | 'error';

/** Estado a partir do fornecedor e do /me (papéis que exigem MFA). */
export async function resolveSessionStatus(
  gateway: AuthGateway,
  fetchMe: (token: string) => Promise<{ mfa: { required: boolean } } | null>,
): Promise<SessionStatus> {
  const token = await gateway.getAccessToken();
  if (!token) return 'signedOut';
  const mfa = await gateway.mfaStatus();
  if (!mfa.ok) return mfa.error === 'NO_SESSION' ? 'signedOut' : 'error';
  if (mfa.data.current === 'aal1' && mfa.data.next === 'aal2') return 'needsCode';
  const me = await fetchMe(token);
  if (me?.mfa.required && mfa.data.factors.length === 0) return 'needsEnroll';
  return 'signedIn';
}
