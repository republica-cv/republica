import Constants from 'expo-constants';

/**
 * Endereço da API (só a API `/api/v1` dá acesso a dados — ADR-002).
 * - Builds (staging, produção): `EXPO_PUBLIC_API_URL`.
 * - Desenvolvimento no Expo Go, sem variável: o computador que serve a app, porta 4000
 *   (o telemóvel e o computador na mesma rede).
 */
function apiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && host) return `http://${host}:4000`;
  throw new Error('Falta EXPO_PUBLIC_API_URL (endereço da API).');
}

export const config = {
  apiUrl: apiUrl(),
  /** Fora de produção, os conteúdos são de demonstração (aviso DEMO). */
  isProduction: process.env.EXPO_PUBLIC_APP_ENV === 'production',
};
