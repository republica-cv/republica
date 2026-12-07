import type { AuthCookieConfig } from '@republica/auth/ssr';

/**
 * Configuração do servidor do espaço cívico (civica.republica.cv). Sem valores secretos:
 * só URLs e a chave pública. Em desenvolvimento, sem variáveis, aponta para a API e o
 * site locais.
 */
const trim = (url: string) => url.replace(/\/$/, '');

export const config = {
  appEnv: process.env.APP_ENV ?? 'development',
  /** URL deste espaço (cookies Secure e CSP com upgrade-insecure-requests em HTTPS). */
  civicUrl: trim(process.env.CIVIC_URL ?? 'http://localhost:3002'),
  /** Site público: criar conta, recuperar a password, propostas, ser membro. */
  webUrl: trim(process.env.PUBLIC_WEB_URL ?? 'http://localhost:3000'),
  /** API usada pelo servidor Next (pode ser interna). */
  apiUrl: trim(
    process.env.API_INTERNAL_URL ?? process.env.PUBLIC_API_URL ?? 'http://localhost:4000',
  ),
} as const;

export const isProduction = config.appEnv === 'production';

/** Autenticação por cookies httpOnly (@republica/auth/ssr), presos a este subdomínio. */
export const AUTH_CONFIG: AuthCookieConfig = {
  supabaseUrl: trim(process.env.SUPABASE_URL ?? ''),
  publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '',
  secure: config.civicUrl.startsWith('https://'),
};
