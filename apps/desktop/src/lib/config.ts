/**
 * Endereços da app de desktop (só a API `/api/v1` dá acesso a dados — ADR-002).
 * Definidos no build (VITE_*); sem eles, os serviços locais de desenvolvimento.
 */
const trim = (url: string) => url.replace(/\/$/, '');

export const config = {
  apiUrl: trim(import.meta.env.VITE_API_URL ?? 'http://localhost:4000'),
  webUrl: trim(import.meta.env.VITE_WEB_URL ?? 'http://localhost:3000'),
  /** Autenticação (ADR-004): sem estes dois valores, o login fica indisponível. */
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || null,
  supabasePublishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || null,
  /** Fora de produção, os conteúdos são de demonstração (aviso DEMO). */
  isProduction: import.meta.env.VITE_APP_ENV === 'production',
};
