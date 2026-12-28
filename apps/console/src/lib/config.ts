import type { AuthCookieConfig } from '@republica/auth/ssr';

/**
 * Configuração do servidor do painel das organizações. Sem valores secretos: só URLs e a
 * chave pública. Em desenvolvimento, sem variáveis, aponta para a API e o site locais.
 */
const trim = (url: string) => url.replace(/\/$/, '');

export const config = {
  appEnv: process.env.APP_ENV ?? 'development',
  /** URL deste painel (cookies Secure em HTTPS). */
  consoleUrl: trim(process.env.CONSOLE_URL ?? 'http://localhost:3003'),
  /** Site público (ligação "ver no site"). */
  webUrl: trim(process.env.PUBLIC_WEB_URL ?? 'http://localhost:3000'),
  /** API usada pelo servidor Next (pode ser interna). */
  apiUrl: trim(
    process.env.API_INTERNAL_URL ?? process.env.PUBLIC_API_URL ?? 'http://localhost:4000',
  ),
} as const;

export const isProduction = config.appEnv === 'production';

/** Autenticação por cookies httpOnly (@republica/auth/ssr). */
export const AUTH_CONFIG: AuthCookieConfig = {
  supabaseUrl: trim(process.env.SUPABASE_URL ?? ''),
  publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '',
  secure: config.consoleUrl.startsWith('https://'),
};
