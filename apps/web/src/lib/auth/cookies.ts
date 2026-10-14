import type { CookieOptions } from '@supabase/ssr';
import { config } from '../config';

/**
 * Cookies da sessão: httpOnly (o JavaScript do navegador nunca vê os tokens),
 * SameSite=Lax (CSRF) e Secure fora de localhost (docs/security.md).
 */
export const AUTH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.siteUrl.startsWith('https://'),
  path: '/',
};

/** Prefixo dos cookies do Supabase Auth (sb-<ref>-auth-token…). */
export const hasAuthCookie = (names: string[]) =>
  names.some((n) => n.startsWith('sb-') && n.includes('-auth-token'));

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
