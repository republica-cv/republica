/**
 * Caminhos de regresso depois do login. Só caminhos internos: impede
 * redirecionamentos abertos (`?next=https://site-malicioso`).
 */
export const DEFAULT_AFTER_SIGN_IN = '/perfil';

export function safeNext(value: unknown, fallback = DEFAULT_AFTER_SIGN_IN): string {
  if (typeof value !== 'string' || value.length > 512) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback;
  // Caracteres de controlo (ex.: "/\t/site") nunca são aceites.
  if ([...value].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return fallback;
  return value;
}

const withNext = (path: string, next: string) =>
  next === DEFAULT_AFTER_SIGN_IN ? path : `${path}?next=${encodeURIComponent(next)}`;

export const signInPath = (next: string) => withNext('/entrar', safeNext(next));
export const verifyPath = (next: string) => withNext('/entrar/verificar', safeNext(next));
