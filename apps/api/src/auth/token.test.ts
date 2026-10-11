import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTokenVerifier, InvalidTokenError, type TokenVerifier } from './token.ts';

const ISSUER = 'https://test-project.supabase.co/auth/v1';
const USER = '00000000-0000-4000-8000-000000000004';
const SESSION = 'a9a5906a-6127-4ecf-bcf9-19ed8fcf4854';

let verify: TokenVerifier;
type PrivateKey = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
let privateKey: PrivateKey;
let otherKey: PrivateKey;

beforeAll(async () => {
  const pair = await generateKeyPair('ES256', { extractable: true });
  privateKey = pair.privateKey;
  otherKey = (await generateKeyPair('ES256')).privateKey;
  const jwk: JWK = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256' };
  verify = createTokenVerifier({ issuer: ISSUER, keys: createLocalJWKSet({ keys: [jwk] }) });
});

function token(
  claims: Record<string, unknown> = {},
  { key = privateKey, issuer = ISSUER, audience = 'authenticated', expiresIn = '1h' } = {},
) {
  return new SignJWT({ session_id: SESSION, aal: 'aal1', role: 'authenticated', ...claims })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setSubject(USER)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key);
}

async function reason(promise: Promise<unknown>) {
  try {
    await promise;
    return 'aceite';
  } catch (err) {
    return err instanceof InvalidTokenError ? err.reason : 'outro erro';
  }
}

describe('verificação de tokens', () => {
  it('aceita um token válido e extrai utilizador, sessão e nível de garantia', async () => {
    const claims = await verify(
      await token({ aal: 'aal2', user_metadata: { full_name: '  Ana  ' } }),
    );
    expect(claims).toEqual({
      userId: USER,
      sessionId: SESSION,
      aal: 'aal2',
      suggestedName: 'Ana',
    });
  });

  it('ignora papéis que venham no token (os papéis vêm só da BD)', async () => {
    const claims = await verify(await token({ app_metadata: { roles: ['SUPER_ADMIN'] } }));
    expect(claims).not.toHaveProperty('roles');
  });

  it('rejeita tokens expirados', async () => {
    const old = await new SignJWT({ session_id: SESSION, aal: 'aal1' })
      .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
      .setSubject(USER)
      .setIssuer(ISSUER)
      .setAudience('authenticated')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(privateKey);
    expect(await reason(verify(old))).toBe('expired');
  });

  it('rejeita outro emissor (outro projeto Supabase)', async () => {
    const t = await token({}, { issuer: 'https://outro.supabase.co/auth/v1' });
    expect(await reason(verify(t))).toBe('invalid');
  });

  it('rejeita outra audiência', async () => {
    expect(await reason(verify(await token({}, { audience: 'anon' })))).toBe('invalid');
  });

  it('rejeita assinatura com outra chave', async () => {
    expect(await reason(verify(await token({}, { key: otherKey })))).toBe('invalid');
  });

  it('rejeita tokens sem assinatura (alg: none)', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: USER,
        session_id: SESSION,
        aal: 'aal2',
        iss: ISSUER,
        aud: 'authenticated',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString('base64url');
    expect(await reason(verify(`${header}.${payload}.`))).toBe('invalid');
  });

  it('rejeita utilizadores anónimos', async () => {
    expect(await reason(verify(await token({ is_anonymous: true })))).toBe('anonymous');
  });

  it('rejeita tokens sem sessão ou com aal desconhecido', async () => {
    expect(await reason(verify(await token({ session_id: undefined })))).toBe('invalid');
    expect(await reason(verify(await token({ aal: 'aal3' })))).toBe('invalid');
  });

  it('rejeita lixo', async () => {
    expect(await reason(verify('isto.nao.e-um-token'))).toBe('invalid');
  });
});
