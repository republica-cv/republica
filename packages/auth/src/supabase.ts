import type { AuthError, SupabaseClient } from '@supabase/supabase-js';
import type { AuthErrorCode, AuthGateway, AuthResult } from './gateway';

/**
 * Implementação Supabase Auth da `AuthGateway` (ADR-004). Recebe um cliente já
 * criado pela app (cookies no Next, armazenamento seguro no Expo/Tauri) e usa-o
 * SÓ para autenticação: dados vêm sempre da API (ADR-002).
 */

const ERROR_MAP: Partial<Record<string, AuthErrorCode>> = {
  invalid_credentials: 'INVALID_CREDENTIALS',
  user_not_found: 'INVALID_CREDENTIALS',
  email_not_confirmed: 'EMAIL_NOT_CONFIRMED',
  mfa_verification_failed: 'INVALID_CODE',
  mfa_verification_rejected: 'INVALID_CODE',
  mfa_challenge_expired: 'CODE_EXPIRED',
  otp_expired: 'CODE_EXPIRED',
  flow_state_expired: 'CODE_EXPIRED',
  flow_state_not_found: 'CODE_EXPIRED',
  bad_code_verifier: 'CODE_EXPIRED',
  weak_password: 'WEAK_PASSWORD',
  same_password: 'SAME_PASSWORD',
  over_request_rate_limit: 'RATE_LIMITED',
  over_email_send_rate_limit: 'RATE_LIMITED',
  session_not_found: 'NO_SESSION',
  session_expired: 'NO_SESSION',
  refresh_token_not_found: 'NO_SESSION',
  refresh_token_already_used: 'NO_SESSION',
};

export function toAuthErrorCode(error: Pick<AuthError, 'code' | 'status'>): AuthErrorCode {
  const mapped = error.code ? ERROR_MAP[error.code] : undefined;
  if (mapped) return mapped;
  if (error.status === 429) return 'RATE_LIMITED';
  if (error.status === 401 || error.status === 403) return 'NO_SESSION';
  return 'UNAVAILABLE';
}

const ok = <T>(data: T): AuthResult<T> => ({ ok: true, data });
const fail = (error: AuthError): AuthResult<never> => ({
  ok: false,
  error: toAuthErrorCode(error),
});

/** Rede em baixo ou fornecedor indisponível: nunca rebenta a página. */
async function guard<T>(run: () => Promise<AuthResult<T>>): Promise<AuthResult<T>> {
  try {
    return await run();
  } catch {
    return { ok: false, error: 'UNAVAILABLE' };
  }
}

export function createSupabaseAuthGateway(client: SupabaseClient): AuthGateway {
  const { auth } = client;

  return {
    signInWithPassword: (email, password) =>
      guard(async () => {
        const { error } = await auth.signInWithPassword({ email, password });
        return error ? fail(error) : ok(undefined);
      }),

    async signOut() {
      // Só este dispositivo; as outras sessões gerem-se no perfil (API).
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    },

    async getAccessToken() {
      try {
        // A API valida sempre o token e a sessão: aqui só se lê (e renova) o token.
        const { data } = await auth.getSession();
        return data.session?.access_token ?? null;
      } catch {
        return null;
      }
    },

    mfaStatus: () =>
      guard(async () => {
        const { data: session } = await auth.getSession();
        if (!session.session) return { ok: false, error: 'NO_SESSION' };
        const [aal, factors] = await Promise.all([
          auth.mfa.getAuthenticatorAssuranceLevel(),
          auth.mfa.listFactors(),
        ]);
        if (aal.error) return fail(aal.error);
        if (factors.error) return fail(factors.error);
        return ok({
          current: aal.data.currentLevel === 'aal2' ? 'aal2' : 'aal1',
          next: aal.data.nextLevel === 'aal2' ? 'aal2' : 'aal1',
          factors: factors.data.totp.map((f) => ({ id: f.id, createdAt: f.created_at })),
        });
      }),

    enrollTotp: () =>
      guard(async () => {
        const existing = await auth.mfa.listFactors();
        if (existing.error) return fail(existing.error);
        // Tentativas anteriores por concluir bloqueiam uma nova ativação.
        for (const factor of existing.data.all) {
          if (factor.factor_type === 'totp' && factor.status === 'unverified') {
            await auth.mfa.unenroll({ factorId: factor.id });
          }
        }
        const { data, error } = await auth.mfa.enroll({ factorType: 'totp' });
        if (error) return fail(error);
        return ok({
          factorId: data.id,
          qrCode: data.totp.qr_code,
          secret: data.totp.secret,
          uri: data.totp.uri,
        });
      }),

    verifyTotp: (factorId, code) =>
      guard(async () => {
        const { error } = await auth.mfa.challengeAndVerify({ factorId, code });
        return error ? fail(error) : ok(undefined);
      }),

    requestPasswordReset: (email, redirectTo) =>
      guard(async () => {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo });
        // Conta inexistente não é erro visível (evita enumeração); limites de envio são.
        if (error && toAuthErrorCode(error) === 'RATE_LIMITED') return fail(error);
        return ok(undefined);
      }),

    exchangeCode: (code) =>
      guard(async () => {
        const { error } = await auth.exchangeCodeForSession(code);
        return error ? fail(error) : ok(undefined);
      }),

    confirmEmail: (token) =>
      guard(async () => {
        const { error } = await auth.verifyOtp({ token_hash: token, type: 'signup' });
        return error ? fail(error) : ok(undefined);
      }),

    signInWithLinkToken: (token) =>
      guard(async () => {
        const { error } = await auth.verifyOtp({ token_hash: token, type: 'magiclink' });
        return error ? fail(error) : ok(undefined);
      }),

    updatePassword: (password) =>
      guard(async () => {
        const { error } = await auth.updateUser({ password });
        return error ? fail(error) : ok(undefined);
      }),
  };
}
