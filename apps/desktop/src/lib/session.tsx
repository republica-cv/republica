import type { AuthErrorCode, AuthResult, TotpEnrollment } from '@republica/auth/gateway';
import { createNativeAuthGateway, type NativeAuthGateway } from '@republica/auth/native';
import { resolveSessionStatus, type SessionStatus } from '@republica/auth/session';
import { createApiClient } from '@republica/api-client';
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
import { config } from './config';
import { secureStorage } from './secure-storage';

/**
 * Sessão da app de desktop (ADR-004): o fornecedor fica atrás da AuthGateway e os tokens no
 * cofre do sistema. Estados e fluxo partilhados com o mobile (@republica/auth/session):
 * login → código do segundo fator → ativação obrigatória do MFA → sessão aberta.
 * Quem decide o acesso é sempre a API.
 */
export type { SessionStatus };

type Outcome = AuthErrorCode | null;
type FetchMe = (token: string) => Promise<{ mfa: { required: boolean } } | null>;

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

const defaultGateway: NativeAuthGateway | null =
  config.supabaseUrl && config.supabasePublishableKey
    ? createNativeAuthGateway({
        supabaseUrl: config.supabaseUrl,
        publishableKey: config.supabasePublishableKey,
        storage: secureStorage,
      })
    : null;

const defaultFetchMe: FetchMe = async (token) => {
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
  fetchMe?: FetchMe;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>(gateway ? 'loading' : 'unavailable');

  const refresh = useCallback(async () => {
    if (!gateway) return;
    setStatus(await resolveSessionStatus(gateway, fetchMe));
  }, [gateway, fetchMe]);

  /** Sem sessão: nada da conta fica em memória. */
  const forget = useCallback(() => {
    queryClient.removeQueries({ queryKey: ['me'] });
    setStatus('signedOut');
  }, [queryClient]);

  useEffect(() => {
    if (!gateway) return;
    void resolveSessionStatus(gateway, fetchMe).then(setStatus);
    const stop = gateway.onSignedOut(forget);
    // Renova o token só com a janela visível (minimizada, não faz pedidos).
    const onVisibility = () => gateway.setForeground(document.visibilityState === 'visible');
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [gateway, fetchMe, forget]);

  const session = useMemo<Session>(() => {
    if (!gateway) {
      const unavailable = async (): Promise<Outcome> => 'UNAVAILABLE';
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
