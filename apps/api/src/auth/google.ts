import { createHmac } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from 'jose';

/**
 * Entrar com Google (ADR-017). A troca do código e a verificação da identidade fazem-se
 * só na API, que é a única a ter a chave secreta do cliente OAuth. O fornecedor de
 * autenticação (Supabase) não precisa de conhecer o Google: a sessão abre-se com a
 * administração de contas (ver `AccountProvider.signInToken`).
 */

export interface GoogleIdentity {
  /** Identificador estável da conta Google (`sub`). */
  subject: string;
  /** Email confirmado pela Google, em minúsculas. */
  email: string;
  name: string | null;
}

/** Código inválido, gasto ou de outro cliente, `nonce` errado ou email por verificar. */
export class GoogleAuthError extends Error {
  constructor(readonly reason: 'invalid_code' | 'invalid_token' | 'unverified_email') {
    super(`Entrar com Google: ${reason}`);
    this.name = 'GoogleAuthError';
  }
}

export interface GoogleAuthClient {
  exchange(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
    nonce: string;
  }): Promise<GoogleIdentity>;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export function createGoogleAuthClient(options: {
  clientId: string;
  clientSecret: string;
  fetch?: typeof fetch;
  /** Chaves públicas da Google (substituível nos testes). */
  keys?: JWTVerifyGetKey;
}): GoogleAuthClient {
  const http = options.fetch ?? fetch;
  const keys =
    options.keys ?? createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

  return {
    async exchange({ code, codeVerifier, redirectUri, nonce }) {
      const res = await http(TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          code_verifier: codeVerifier,
          redirect_uri: redirectUri,
          client_id: options.clientId,
          client_secret: options.clientSecret,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const body = (await res.json().catch(() => ({}))) as { id_token?: unknown };
      // 400 da Google: código inválido, gasto, de outro endereço de regresso ou PKCE errado.
      if (res.status === 400) throw new GoogleAuthError('invalid_code');
      if (!res.ok || typeof body.id_token !== 'string') {
        throw new Error(`Google respondeu ${res.status}`);
      }

      let claims: Record<string, unknown>;
      try {
        ({ payload: claims } = await jwtVerify(body.id_token, keys, {
          issuer: ISSUERS,
          audience: options.clientId,
        }));
      } catch {
        throw new GoogleAuthError('invalid_token');
      }
      if (claims.nonce !== nonce) throw new GoogleAuthError('invalid_token');
      const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
      if (!email || claims.email_verified !== true) {
        throw new GoogleAuthError('unverified_email');
      }
      return {
        subject: String(claims.sub ?? ''),
        email,
        name: typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim() : null,
      };
    },
  };
}

// ───────────────────────── Bilhete para contas novas ─────────────────────────

/**
 * Entre o regresso da Google e a aceitação dos termos passa algum tempo, e o código da
 * Google só serve uma vez. A API emite um bilhete assinado e curto (15 minutos) com a
 * identidade já verificada; a web guarda-o num cookie httpOnly e devolve-o com a aceitação.
 */
const TICKET_AUDIENCE = 'republica:google-signup';
const TICKET_TTL = '15m';

export interface SignupTickets {
  issue(identity: GoogleIdentity): Promise<string>;
  /** null se o bilhete for inválido ou tiver expirado. */
  read(ticket: string): Promise<GoogleIdentity | null>;
}

/** Chave HMAC própria, derivada de um segredo que a API já tem (não exige configuração nova). */
export function createSignupTickets(secret: string): SignupTickets {
  const key = createHmac('sha256', secret).update('republica:google-signup-ticket:v1').digest();
  return {
    issue: ({ subject, email, name }) =>
      new SignJWT({ email, name })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(subject)
        .setAudience(TICKET_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(TICKET_TTL)
        .sign(key),
    async read(ticket) {
      try {
        const { payload } = await jwtVerify(ticket, key, {
          audience: TICKET_AUDIENCE,
          algorithms: ['HS256'],
        });
        if (typeof payload.email !== 'string' || typeof payload.sub !== 'string') return null;
        return {
          subject: payload.sub,
          email: payload.email,
          name: typeof payload.name === 'string' ? payload.name : null,
        };
      } catch {
        return null;
      }
    },
  };
}
