import { describe, expect, it } from 'vitest';
import { createChunkedStorage, type SecretBackend } from './chunked-storage';
import type { AuthGateway, AuthResult, MfaStatus } from './gateway';
import { resolveSessionStatus } from './session';

/** Cofre simulado que, como os reais, recusa valores acima do limite. */
function memoryBackend(limit: number) {
  const store = new Map<string, string>();
  const backend: SecretBackend = {
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => {
      if (value.length > limit) throw new Error('valor demasiado grande');
      store.set(key, value);
    },
    delete: async (key) => {
      store.delete(key);
    },
  };
  return { store, backend };
}

describe('createChunkedStorage', () => {
  it('guarda valores grandes em partes e devolve-os intactos', async () => {
    const { backend } = memoryBackend(100);
    const storage = createChunkedStorage(backend, 100);
    const big = 'abc'.repeat(1000);
    await storage.setItem('sb-x-auth-token', big);
    expect(await storage.getItem('sb-x-auth-token')).toBe(big);
  });

  it('substituir e apagar não deixam partes para trás', async () => {
    const { store, backend } = memoryBackend(100);
    const storage = createChunkedStorage(backend, 100);
    await storage.setItem('sb-x-auth-token', 'y'.repeat(950));
    await storage.setItem('sb-x-auth-token', 'curta');
    expect(await storage.getItem('sb-x-auth-token')).toBe('curta');
    expect([...store.keys()].sort()).toEqual(['sb-x-auth-token.0', 'sb-x-auth-token.n']);
    await storage.removeItem('sb-x-auth-token');
    expect(store.size).toBe(0);
    expect(await storage.getItem('sb-x-auth-token')).toBeNull();
  });

  it('uma parte em falta (escrita interrompida) nunca devolve uma sessão parcial', async () => {
    const { store, backend } = memoryBackend(100);
    const storage = createChunkedStorage(backend, 100);
    await storage.setItem('sb-x-auth-token', 'z'.repeat(250));
    store.delete('sb-x-auth-token.1');
    expect(await storage.getItem('sb-x-auth-token')).toBeNull();
  });
});

describe('resolveSessionStatus', () => {
  const ok = <T>(data: T): AuthResult<T> => ({ ok: true, data });
  const status = (current: 'aal1' | 'aal2', next: 'aal1' | 'aal2', factors: number): MfaStatus => ({
    current,
    next,
    factors: Array.from({ length: factors }, (_, i) => ({ id: `f${i}`, createdAt: '2026-01-01' })),
  });
  const gateway = (token: string | null, mfa: AuthResult<MfaStatus>) =>
    ({ getAccessToken: async () => token, mfaStatus: async () => mfa }) as unknown as AuthGateway;
  const me = (required: boolean) => async () => ({ mfa: { required } });

  it('sem token: fora da sessão', async () => {
    expect(
      await resolveSessionStatus(gateway(null, ok(status('aal1', 'aal1', 0))), me(false)),
    ).toBe('signedOut');
  });

  it('segundo fator por verificar: pede o código', async () => {
    expect(await resolveSessionStatus(gateway('t', ok(status('aal1', 'aal2', 1))), me(false))).toBe(
      'needsCode',
    );
  });

  it('papel que exige MFA e sem fator: ativação obrigatória; sem exigência: sessão aberta', async () => {
    const g = gateway('t', ok(status('aal1', 'aal1', 0)));
    expect(await resolveSessionStatus(g, me(true))).toBe('needsEnroll');
    expect(await resolveSessionStatus(g, me(false))).toBe('signedIn');
  });

  it('sessão terminada no fornecedor: fora; sem rede: erro (nunca "entrou")', async () => {
    expect(
      await resolveSessionStatus(gateway('t', { ok: false, error: 'NO_SESSION' }), me(false)),
    ).toBe('signedOut');
    expect(
      await resolveSessionStatus(gateway('t', { ok: false, error: 'UNAVAILABLE' }), me(false)),
    ).toBe('error');
  });
});
