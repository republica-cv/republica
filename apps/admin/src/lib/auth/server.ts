import 'server-only';
import { createApiClient } from '@republica/api-client';
import type { AuthGateway } from '@republica/auth/gateway';
import { createCookieAuthGateway } from '@republica/auth/ssr';
import { DEFAULT_LOCALE, type Me } from '@republica/validation';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { AUTH_CONFIG, config } from '../config';
import { signInPath, verifyPath } from './paths';

/** AuthGateway ligada aos cookies httpOnly deste pedido (ADR-004). */
export const getAuth = cache(async (): Promise<AuthGateway> => {
  const store = await cookies();
  return createCookieAuthGateway(
    AUTH_CONFIG,
    {
      getAll: () => store.getAll(),
      set: ({ name, value, options }) => store.set(name, value, options),
    },
    (await headers()).get('user-agent'),
  );
});

/** Cliente da API com o token da sessão. Nunca em cache. */
export async function authedApi() {
  const auth = await getAuth();
  return createApiClient({
    baseUrl: config.apiUrl,
    locale: DEFAULT_LOCALE,
    getAccessToken: () => auth.getAccessToken(),
    requestInit: { cache: 'no-store' },
  });
}

/** Conta atual (a API decide: token, sessão ativa, papéis), ou null. */
export const getMe = cache(async (): Promise<Me | null> => {
  const auth = await getAuth();
  if (!(await auth.getAccessToken())) return null;
  try {
    return await (await authedApi()).me.get();
  } catch {
    return null;
  }
});

/** Permissões que dão acesso ao painel. Só `proposal:create` (membros) não chega. */
export const PANEL_PERMISSIONS = [
  'proposal:edit',
  'proposal:publish',
  'post:create',
  'post:edit',
  'post:publish',
  'document:create',
  'document:edit',
  'document:publish',
  // Gestão de membros (2.2): coordenadores locais entram só para aprovar pedidos.
  'member:manage',
  // Moderação (2.4): moderadores entram só para rever comentários.
  'comment:moderate',
  // Sondagens (2.6) e consultas (2.7).
  'poll:manage',
  'consultation:manage',
  // Observatório (3.1): editores e analistas.
  'data:manage',
  // Transparência (3.2): a tesouraria.
  'finance:manage',
  // Território (3.3): a equipa e a coordenação regional.
  'territory:manage',
  // Organizações (3B.4): rever os pedidos de partidos e associações.
  'organization:verify',
] as const;

export const hasPanelAccess = (me: Me) =>
  me.permissions.some((p) => (PANEL_PERMISSIONS as readonly string[]).includes(p));

/**
 * Porta do painel. Por ordem:
 * 1. sem sessão → login;
 * 2. papel que exige MFA sem segundo fator → ativar MFA;
 * 3. segundo fator por verificar nesta sessão → código;
 * 4. sem permissões do painel (editoriais ou gestão de membros) → "sem acesso".
 * As permissões vêm da API (efetivas nesta sessão), nunca do token.
 */
export async function requirePanelAccess(returnTo: string): Promise<Me> {
  const me = await getMe();
  if (!me) redirect(signInPath(returnTo));
  const status = await (await getAuth()).mfaStatus();
  if (!status.ok) redirect(signInPath(returnTo));
  if (me.mfa.required && status.data.factors.length === 0) redirect('/seguranca');
  if (status.data.current === 'aal1' && status.data.next === 'aal2') redirect(verifyPath(returnTo));
  if (!hasPanelAccess(me)) redirect('/sem-acesso');
  return me;
}
