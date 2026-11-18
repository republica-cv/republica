import Constants from 'expo-constants';

/**
 * Endereços da app (só a API `/api/v1` dá acesso a dados — ADR-002).
 * - Builds (staging, produção): variáveis `EXPO_PUBLIC_*`.
 * - Desenvolvimento no Expo Go, sem variável: o computador que serve a app
 *   (o telemóvel e o computador na mesma rede).
 */
const devHost = __DEV__ ? Constants.expoConfig?.hostUri?.split(':')[0] : undefined;

function apiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  if (devHost) return `http://${devHost}:4000`;
  throw new Error('Falta EXPO_PUBLIC_API_URL (endereço da API).');
}

/** Site (recuperar password, gerir a conta). Em desenvolvimento, o do computador. */
function webUrl(): string | null {
  const fromEnv = process.env.EXPO_PUBLIC_WEB_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  return devHost ? `http://${devHost}:3000` : null;
}

const extra = (Constants.expoConfig?.extra ?? {}) as {
  supabaseUrl?: string | null;
  supabasePublishableKey?: string | null;
};

export const config = {
  apiUrl: apiUrl(),
  webUrl: webUrl(),
  /** Autenticação (ADR-004): sem estes dois valores, o login fica indisponível. */
  supabaseUrl: extra.supabaseUrl ?? null,
  supabasePublishableKey: extra.supabasePublishableKey ?? null,
  /** Fora de produção, os conteúdos são de demonstração (aviso DEMO). */
  isProduction: process.env.EXPO_PUBLIC_APP_ENV === 'production',
};
