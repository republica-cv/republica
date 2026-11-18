import type {
  AuthErrorCode,
  AuthGateway,
  AuthResult,
  TotpEnrollment,
} from '@republica/auth/gateway';
import { createNativeAuthGateway, type NativeAuthGateway } from '@republica/auth/native';
import { createApiClient } from '@republica/api-client';
import type { Me } from '@republica/validation';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { config } from './config';
import { secureStorage } from './secure-storage';

/**
 * Sessão da app (ADR-004): o fornecedor fica atrás da AuthGateway; os tokens vivem no
 * Keychain/Keystore. O fluxo é o da web: login → código do segundo fator (se a conta o
 * tiver) → ativação obrigatória do MFA (se o papel o exigir) → sessão aberta.
 * Quem decide o acesso é sempre a API.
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

type Outcome = AuthErrorCode | null;

export interface Session {
  status: SessionStatus;
  getAccessToken(): Promise<string | null>;
  signIn(email: string, password: string): Promise<Outcome>;
  verifyCode(code: string): Promise<Outcome>;
  startEnroll(): Promise<AuthResult<TotpEnrollment>>;
  confirmEnroll(factorId: string, code: string): Promise<Outcome>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

/** Estado da sessão a partir do fornecedor e do /me (papéis que exigem MFA). */
export async function resolveStatus(
  gateway: AuthGateway,
  fetchMe: (token: string) => Promise<Pick<Me, 'mfa'> | null>,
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

const defaultGateway: NativeAuthGateway | null =
  config.supabaseUrl && config.supabasePublishableKey
    ? createNativeAuthGateway({
        supabaseUrl: config.supabaseUrl,
        publishableKey: config.supabasePublishableKey,
        storage: secureStorage,
      })
    : null;

const defaultFetchMe = async (token: string) => {
  try {
    return await createApiClient({ baseUrl: config.apiUrl, getAccessToken: () => token }).me.get();
  } catch {
    // Sem rede: o perfil mostra o erro; a API continua a decidir o acesso.
    return null;
  }
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({
  children,
  gateway = defaultGateway,
  fetchMe = defaultFetchMe,
}: {
  children: ReactNode;
  gateway?: NativeAuthGateway | null;
  fetchMe?: (token: string) => Promise<Pick<Me, 'mfa'> | null>;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>(gateway ? 'loading' : 'unavailable');

  const refresh = useCallback(async () => {
    if (!gateway) return;
    setStatus(await resolveStatus(gateway, fetchMe));
  }, [gateway, fetchMe]);

  /** Sem sessão: nada da conta fica em memória. */
  const forget = useCallback(() => {
    queryClient.removeQueries({ queryKey: ['me'] });
    setStatus('signedOut');
  }, [queryClient]);

  useEffect(() => {
    if (!gateway) return;
    void resolveStatus(gateway, fetchMe).then(setStatus);
    const stop = gateway.onSignedOut(forget);
    gateway.setForeground(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', (s) => gateway.setForeground(s === 'active'));
    return () => {
      stop();
      sub.remove();
    };
  }, [gateway, fetchMe, forget]);

  const session = useMemo<Session>(() => {
    const unavailable = async (): Promise<Outcome> => 'UNAVAILABLE';
    if (!gateway) {
      return {
        status,
        getAccessToken: async () => null,
        signIn: unavailable,
        verifyCode: unavailable,
        startEnroll: async () => ({ ok: false, error: 'UNAVAILABLE' }),
        confirmEnroll: unavailable,
        signOut: async () => undefined,
        refresh: async () => undefined,
      };
    }
    const after = async (result: AuthResult): Promise<Outcome> => {
      if (!result.ok) return result.error;
      await refresh();
      return null;
    };
    return {
      status,
      getAccessToken: () => gateway.getAccessToken(),
      signIn: async (email, password) => after(await gateway.signInWithPassword(email, password)),
      async verifyCode(code) {
        const mfa = await gateway.mfaStatus();
        if (!mfa.ok) return mfa.error;
        const factor = mfa.data.factors[0];
        if (!factor) return 'NO_SESSION';
        return after(await gateway.verifyTotp(factor.id, code));
      },
      startEnroll: () => gateway.enrollTotp(),
      confirmEnroll: async (factorId, code) => after(await gateway.verifyTotp(factorId, code)),
      async signOut() {
        await gateway.signOut();
        forget();
      },
      refresh,
    };
  }, [gateway, status, refresh, forget]);

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession fora do SessionProvider');
  return session;
}
