/**
 * Entrar com Google (ADR-017) com a Google, o fornecedor de contas e a BD falsos, e o
 * cliente Google real contra um token assinado localmente (sem rede).
 */
import type { Database } from '@republica/database';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountProvider } from './auth/accounts.ts';
import {
  createGoogleAuthClient,
  GoogleAuthError,
  type GoogleAuthClient,
  type GoogleIdentity,
} from './auth/google.ts';
import { buildTestApp, testConfig } from './test-helpers.ts';

const WEB = 'https://republica.test';
const IDENTITY: GoogleIdentity = { subject: 'g-123', email: 'ana@exemplo.cv', name: 'Ana Silva' };

let existing: { userId: string; confirmed: boolean } | null;
let googleOutcome: GoogleIdentity | Error;
let writes: string[];
let failDb: boolean;
let accounts: AccountProvider;

const google: GoogleAuthClient = {
  exchange: vi.fn(async () => {
    if (googleOutcome instanceof Error) throw googleOutcome;
    return googleOutcome;
  }),
};

function fakeDb(): Database {
  const model = (name: string) => ({
    upsert: async () => {
      writes.push(`${name}.upsert`);
      if (failDb && name === 'userPreferences') throw new Error('BD em baixo');
    },
    findFirst: async () => null,
    create: async (args: { data: { after?: unknown } }) => {
      writes.push(
        name === 'auditLog' ? `auditLog:${JSON.stringify(args.data.after)}` : `${name}.create`,
      );
    },
  });
  const tx = Object.fromEntries(
    ['user', 'profile', 'userPreferences', 'userRole', 'consent', 'auditLog'].map((n) => [
      n,
      model(n),
    ]),
  );
  return { $transaction: async (fn: (t: unknown) => unknown) => fn(tx) } as unknown as Database;
}

beforeEach(() => {
  existing = null;
  googleOutcome = IDENTITY;
  writes = [];
  failDb = false;
  accounts = {
    createUnconfirmed: vi.fn(async () => ({ kind: 'exists' as const })),
    remove: vi.fn(async () => undefined),
    findByEmail: vi.fn(async () => existing),
    createConfirmed: vi.fn(async () => ({ kind: 'created' as const, userId: 'u-novo' })),
    confirmEmail: vi.fn(async () => undefined),
    signInToken: vi.fn(async () => 'tok-sessao'),
  };
});

const app = () =>
  buildTestApp({
    db: fakeDb(),
    accounts,
    google,
    config: testConfig({
      publicWebUrl: WEB,
      supabaseAdmin: { url: 'https://auth.test', secretKey: 'segredo-de-teste-com-mais-de-20' },
    }),
  });

const signInBody = {
  code: 'codigo-da-google',
  codeVerifier: 'v'.repeat(43),
  redirectUri: `${WEB}/auth/google/callback`,
  nonce: 'n'.repeat(16),
  locale: 'pt-PT',
};
type Server = Awaited<ReturnType<typeof app>>;
const signIn = (server: Server, payload: object = signInBody) =>
  server.inject({ method: 'POST', url: '/api/v1/auth/google', payload });
const complete = (server: Server, payload: object) =>
  server.inject({ method: 'POST', url: '/api/v1/auth/google/complete', payload });

describe('POST /api/v1/auth/google', () => {
  it('conta existente: abre a sessão sem criar nada', async () => {
    existing = { userId: 'u-1', confirmed: true };
    const res = await signIn(await app());
    expect([res.statusCode, res.json()]).toEqual([
      200,
      { status: 'signed_in', token: 'tok-sessao' },
    ]);
    expect(accounts.signInToken).toHaveBeenCalledWith('ana@exemplo.cv');
    expect(accounts.confirmEmail).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('conta criada pelo formulário e nunca confirmada: a Google confirma o email', async () => {
    existing = { userId: 'u-1', confirmed: false };
    const res = await signIn(await app());
    expect(res.json().status).toBe('signed_in');
    expect(accounts.confirmEmail).toHaveBeenCalledWith('u-1');
  });

  it('sem conta: pede os termos com um bilhete curto, sem criar nada ainda', async () => {
    const res = await signIn(await app());
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({
      status: 'needs_terms',
      email: 'ana@exemplo.cv',
      displayName: 'Ana Silva',
    });
    expect(body.ticket).toEqual(expect.any(String));
    expect(accounts.createConfirmed).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('só aceita o endereço de regresso do nosso site', async () => {
    const res = await signIn(await app(), {
      ...signInBody,
      redirectUri: 'https://atacante.test/auth/google/callback',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.details).toEqual([{ path: 'body.redirectUri', issue: 'invalid' }]);
    expect(google.exchange).not.toHaveBeenCalledWith(
      expect.objectContaining({ redirectUri: 'https://atacante.test/auth/google/callback' }),
    );
  });

  it('código inválido ou email por verificar: 400 com o motivo', async () => {
    googleOutcome = new GoogleAuthError('unverified_email');
    const res = await signIn(await app());
    expect(res.statusCode).toBe(400);
    expect(res.json().error.details).toEqual([{ path: 'body.code', issue: 'unverified_email' }]);
  });

  it('sem o cliente OAuth configurado: 503', async () => {
    const server = await buildTestApp({ accounts, google: null, db: fakeDb() });
    expect((await signIn(server)).statusCode).toBe(503);
  });
});

describe('POST /api/v1/auth/google/complete', () => {
  async function ticket(server: Server) {
    return (await signIn(server)).json().ticket as string;
  }
  const accept = { displayName: 'Ana', locale: 'pt-PT', acceptTerms: true };

  it('cria a conta confirmada com as mesmas regras do registo e abre a sessão', async () => {
    const server = await app();
    const res = await complete(server, { ...accept, ticket: await ticket(server) });
    expect([res.statusCode, res.json()]).toEqual([
      200,
      { status: 'signed_in', token: 'tok-sessao' },
    ]);
    expect(accounts.createConfirmed).toHaveBeenCalledWith({
      email: 'ana@exemplo.cv',
      displayName: 'Ana',
    });
    expect(writes).toEqual([
      'user.upsert',
      'profile.upsert',
      'userPreferences.upsert',
      'userRole.create',
      'consent.create',
      'consent.create',
      'auditLog:{"consents":["terms","privacy"],"textVersion":"2026-11-provisorio","method":"google"}',
    ]);
  });

  it('sem aceitar os termos ou com um bilhete falso: 400, nada criado', async () => {
    const server = await app();
    const noTerms = await complete(server, {
      ...accept,
      acceptTerms: false,
      ticket: await ticket(server),
    });
    expect(noTerms.statusCode).toBe(400);
    const forged = await complete(server, { ...accept, ticket: 'eyJ.falso.bilhete' });
    expect(forged.statusCode).toBe(400);
    expect(forged.json().error.details).toEqual([{ path: 'body.ticket', issue: 'expired' }]);
    expect(accounts.createConfirmed).not.toHaveBeenCalled();
  });

  it('se a conta entretanto já existe, só abre a sessão', async () => {
    const server = await app();
    const t = await ticket(server);
    existing = { userId: 'u-1', confirmed: true };
    const res = await complete(server, { ...accept, ticket: t });
    expect(res.json().status).toBe('signed_in');
    expect(accounts.createConfirmed).not.toHaveBeenCalled();
  });

  it('falha da BD: desfaz a conta no fornecedor', async () => {
    const server = await app();
    const t = await ticket(server);
    failDb = true;
    const res = await complete(server, { ...accept, ticket: t });
    expect(res.statusCode).toBe(500);
    expect(accounts.remove).toHaveBeenCalledWith('u-novo');
  });
});

describe('cliente Google', () => {
  const clientId = 'cliente.apps.googleusercontent.com';

  async function setup(claims: Record<string, unknown>) {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
    const idToken = await new SignJWT({ email_verified: true, nonce: 'n'.repeat(16), ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer('https://accounts.google.com')
      .setAudience(clientId)
      .setSubject('g-1')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
    const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) =>
      Response.json({ id_token: idToken }),
    );
    const client = createGoogleAuthClient({
      clientId,
      clientSecret: 'segredo',
      fetch: fetch as unknown as typeof globalThis.fetch,
      keys: createLocalJWKSet({ keys: [jwk] }),
    });
    const input = {
      code: 'c',
      codeVerifier: 'v'.repeat(43),
      redirectUri: `${WEB}/auth/google/callback`,
      nonce: 'n'.repeat(16),
    };
    return { client, fetch, input };
  }

  it('troca o código com PKCE e devolve o email verificado em minúsculas', async () => {
    const { client, fetch, input } = await setup({ email: 'Ana@Exemplo.CV', name: 'Ana' });
    expect(await client.exchange(input)).toEqual({
      subject: 'g-1',
      email: 'ana@exemplo.cv',
      name: 'Ana',
    });
    const sent = new URLSearchParams(String(fetch.mock.calls[0]?.[1]?.body));
    expect(sent.get('code_verifier')).toBe(input.codeVerifier);
    expect(sent.get('redirect_uri')).toBe(input.redirectUri);
  });

  it('recusa email por verificar e nonce trocado', async () => {
    const unverified = await setup({ email: 'a@b.cv', email_verified: false });
    await expect(unverified.client.exchange(unverified.input)).rejects.toMatchObject({
      reason: 'unverified_email',
    });
    const otherNonce = await setup({ email: 'a@b.cv', nonce: 'outro'.repeat(4) });
    await expect(otherNonce.client.exchange(otherNonce.input)).rejects.toMatchObject({
      reason: 'invalid_token',
    });
  });
});
