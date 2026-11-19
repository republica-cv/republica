import type { Platform as AppPlatform } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { useApi } from './api';
import { useSession } from './session';

/**
 * Feature flags (docs/feature-flags.md): a API avalia as regras para esta pessoa e
 * plataforma. Falha fechada: a carregar, sem rede ou com erro, a flag fica desligada.
 */
const platform: AppPlatform | undefined =
  Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : undefined;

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
