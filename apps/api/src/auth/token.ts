import type { AssuranceLevel } from '@republica/auth';
import { createRemoteJWKSet, errors as joseErrors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';

/** Claims do access token do Supabase Auth que a API usa. Os papéis NUNCA vêm do token. */
const claimsSchema = z.object({
  sub: z.uuid(),
  session_id: z.uuid(),
  aal: z.enum(['aal1', 'aal2']),
  is_anonymous: z.boolean().optional(),
  user_metadata: z.record(z.string(), z.unknown()).optional(),
});

export interface TokenClaims {
  userId: string;
  sessionId: string;
  aal: AssuranceLevel;
  /** Nome sugerido pelo fornecedor (Google, formulário de registo), usado só no 1.º login. */
  suggestedName: string | null;
}

export type TokenVerifier = (token: string) => Promise<TokenClaims>;

export class InvalidTokenError extends Error {
  constructor(readonly reason: 'expired' | 'invalid' | 'anonymous') {
    super(reason);
  }
}

export interface TokenVerifierOptions {
  /** Ex.: https://<ref>.supabase.co/auth/v1 */
  issuer: string;
  /** Chaves públicas (JWKS). Por defeito, o endpoint do emissor; nos testes, chaves locais. */
  keys?: JWTVerifyGetKey;
}

export function jwksUrlFor(issuer: string): URL {
  return new URL(`${issuer}/.well-known/jwks.json`);
}

/**
 * Verifica assinatura (ES256/RS256 via JWKS, com cache), emissor, audiência e validade.
 * Algoritmos fixos: impede ataques de `alg: none` ou de troca de algoritmo.
 */
export function createTokenVerifier({ issuer, keys }: TokenVerifierOptions): TokenVerifier {
  const getKey = keys ?? createRemoteJWKSet(jwksUrlFor(issuer), { cacheMaxAge: 10 * 60_000 });

  return async (token) => {
    let payload: unknown;
    try {
      ({ payload } = await jwtVerify(token, getKey, {
        issuer,
        audience: 'authenticated',
        algorithms: ['ES256', 'RS256'],
        clockTolerance: 30,
      }));
    } catch (err) {
      throw new InvalidTokenError(err instanceof joseErrors.JWTExpired ? 'expired' : 'invalid');
    }

    const parsed = claimsSchema.safeParse(payload);
    if (!parsed.success) throw new InvalidTokenError('invalid');
    if (parsed.data.is_anonymous) throw new InvalidTokenError('anonymous');

    const meta = parsed.data.user_metadata ?? {};
    const name = meta.full_name ?? meta.name;
    return {
      userId: parsed.data.sub,
      sessionId: parsed.data.session_id,
      aal: parsed.data.aal,
      suggestedName: typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : null,
    };
  };
}
