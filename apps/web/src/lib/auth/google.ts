import 'server-only';
import { ApiClientError, createApiClient } from '@republica/api-client';
import type { GoogleAuthResponse } from '@republica/validation';
import { cookies } from 'next/headers';
import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config';
import { SESSION_HINT_COOKIE, SESSION_HINT_OPTIONS } from './cookies';
import { getAuth } from './server';

/**
 * Entrar com Google (ADR-017), do lado da web. O navegador só vê a ida à Google e o
 * regresso; o código, a prova PKCE e o token de sessão ficam entre o servidor da web e a
 * API. O `state`, o PKCE e o `nonce` guardam-se num cookie httpOnly curto.
 */
export const GOOGLE_AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_FLOW_COOKIE = 'republica_google_flow';
export const GOOGLE_SIGNUP_COOKIE = 'republica_google_signup';
export const googleCallbackUrl = () => `${config.siteUrl}/auth/google/callback`;

const secure = config.siteUrl.startsWith('https://');
export const FLOW_COOKIE_OPTIONS = {
  httpOnly: true,
  // Lax: o cookie acompanha o regresso da Google (navegação de topo).
  sameSite: 'lax' as const,
  secure,
  path: '/auth/google',
  maxAge: 10 * 60,
};
export const SIGNUP_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure,
  path: '/',
  maxAge: 15 * 60,
};

const b64url = (bytes: Buffer) => bytes.toString('base64url');

export interface GoogleFlow {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
  locale: string;
}

export function newFlow(next: string, locale: string): { flow: GoogleFlow; authorizeUrl: URL } {
  const flow: GoogleFlow = {
    state: b64url(randomBytes(24)),
    verifier: b64url(randomBytes(48)),
    nonce: b64url(randomBytes(24)),
    next,
    locale,
  };
  const url = new URL(GOOGLE_AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: googleCallbackUrl(),
    response_type: 'code',
    scope: 'openid email profile',
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: b64url(createHash('sha256').update(flow.verifier).digest()),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return { flow, authorizeUrl: url };
}

/** Lê um cookie JSON; null se faltar ou estiver estragado. */
export function readJsonCookie<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export interface GoogleSignup {
  ticket: string;
  email: string;
  displayName: string;
  next: string;
}

/** Motivo para mostrar em `/entrar?google=…` quando algo falha. */
export type GoogleFailure = 'erro' | 'email' | 'expirou';

export function failureOf(e: unknown): GoogleFailure {
  if (e instanceof ApiClientError) {
    const issues = e.details.map((d) => d.issue);
    if (issues.includes('unverified_email')) return 'email';
    if (issues.includes('expired')) return 'expirou';
  }
  return 'erro';
}

/** Cliente da API sem sessão (o servidor da web fala com a API). */
export const googleApi = (locale: string) =>
  createApiClient({ baseUrl: config.apiUrl, locale: locale === 'en' ? 'en' : 'pt-PT' }).auth;

/** Abre a sessão com o token da API (cookies httpOnly) e acende o sinal da interface. */
export async function openSession(
  response: Extract<GoogleAuthResponse, { status: 'signed_in' }>,
): Promise<boolean> {
  const auth = await getAuth();
  const result = await auth.signInWithLinkToken?.(response.token);
  if (!result?.ok) return false;
  (await cookies()).set(SESSION_HINT_COOKIE, '1', SESSION_HINT_OPTIONS);
  return true;
}
