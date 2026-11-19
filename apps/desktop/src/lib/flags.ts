import type { Platform } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useApi } from './api';
import { useSession } from './session';

/**
 * Feature flags (docs/feature-flags.md): a API avalia as regras para esta pessoa e
 * plataforma. Falha fechada: a carregar, sem rede ou com erro, a flag fica desligada.
 */

/** Sistema da app de computador, a partir do user agent do WebView. */
export function desktopPlatform(userAgent: string): Platform | undefined {
  if (/Windows/i.test(userAgent)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(userAgent)) return 'macos';
  if (/Linux/i.test(userAgent)) return 'linux';
  return undefined;
}

const platform = desktopPlatform(globalThis.navigator?.userAgent ?? '');

export function useFlags() {
  const api = useApi();
  const { status } = useSession();
  return useQuery({
    // Muda com a sessão: entrar ou sair volta a pedir (regras por papel).
    queryKey: ['flags', platform, status],
    queryFn: () => api.flags(platform),
    staleTime: 5 * 60_000,
  });
}

export function useFlag(key: string): boolean {
  return useFlags().data?.flags[key] === true;
}
