import type { AuthCookieConfig } from '@republica/auth/ssr';
import type { CookieOptions } from '@supabase/ssr';
import { config } from '../config';

export { hasAuthCookie } from '@republica/auth/ssr';

/** Ligação ao fornecedor de autenticação (cookies httpOnly, Secure em HTTPS). */
export const AUTH_CONFIG: AuthCookieConfig = {
  supabaseUrl: config.supabaseUrl,
  publishableKey: config.supabasePublishableKey,
  secure: config.siteUrl.startsWith('https://'),
};

/**
 * Sinal sem dados para a interface ("há sessão"): permite à topbar mostrar "Perfil"
 * sem tornar as páginas públicas dinâmicas. Não dá acesso a nada; a API decide sempre.
 */
export const SESSION_HINT_COOKIE = 'republica_session';
export const SESSION_HINT_OPTIONS: CookieOptions = {
  httpOnly: false,
  sameSite: 'lax',
  secure: config.siteUrl.startsWith('https://'),
  path: '/',
  maxAge: 60 * 60 * 24 * 30,
};
