/**
 * Caminhos de regresso depois do login. Só caminhos internos: impede
 * redirecionamentos abertos (`?next=https://site-malicioso`).
 */
export const HOME = '/';

export function safeNext(value: unknown, fallback = HOME): string {
  if (typeof value !== 'string' || value.length > 512) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback;
  if ([...value].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return fallback;
  return value;
}

const withNext = (path: string, next: string) =>
  next === HOME ? path : `${path}?next=${encodeURIComponent(next)}`;

export const signInPath = (next: string) => withNext('/entrar', safeNext(next));
export const verifyPath = (next: string) => withNext('/entrar/verificar', safeNext(next));

/** Header interno com o caminho pedido (definido pelo proxy). */
export const PATH_HEADER = 'x-console-path';
