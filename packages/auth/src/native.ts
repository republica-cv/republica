import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import type { AuthGateway } from './gateway';
import { createSupabaseAuthGateway } from './supabase';

/**
 * AuthGateway para apps nativas (Expo; ADR-004, ADR-006). A sessão fica no armazenamento
 * que a app indicar (no telemóvel, o Keychain/Keystore) e o cliente serve SÓ para
 * autenticação: os dados vêm sempre da API (ADR-002).
 */
export interface NativeAuthConfig {
  supabaseUrl: string;
  publishableKey: string;
  /** Armazenamento seguro do dispositivo (nunca AsyncStorage em texto simples). */
  storage: SupportedStorage;
}

export interface NativeAuthGateway extends AuthGateway {
  /**
   * A sessão terminou fora da app (expirou, ou foi terminada noutro dispositivo e a
   * renovação falhou). Devolve a função para deixar de ouvir.
   */
  onSignedOut(listener: () => void): () => void;
  /** Renova o token só com a app em primeiro plano (recomendação para apps nativas). */
  setForeground(active: boolean): void;
}

export function createNativeAuthGateway(config: NativeAuthConfig): NativeAuthGateway {
  const client = createClient(config.supabaseUrl, config.publishableKey, {
    auth: {
      storage: config.storage,
      persistSession: true,
      autoRefreshToken: true,
      // Sem URLs de retorno na app: a recuperação de password faz-se no site.
      detectSessionInUrl: false,
    },
  });
  return {
    ...createSupabaseAuthGateway(client),
    onSignedOut(listener) {
      const { data } = client.auth.onAuthStateChange((event) => {
        // Fora da callback: chamar o cliente aqui dentro pode bloquear (supabase-js).
        if (event === 'SIGNED_OUT') setTimeout(listener, 0);
      });
      return () => data.subscription.unsubscribe();
    },
    setForeground(active) {
      void (active ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh());
    },
  };
}
