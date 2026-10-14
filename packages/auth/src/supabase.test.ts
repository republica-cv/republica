/**
 * Adapter Supabase: mapa de erros (sempre) e fluxo real contra o Supabase de
 * desenvolvimento com a conta DEMO "member" (só quando o .env.local existe).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { createSupabaseAuthGateway, toAuthErrorCode } from './supabase';

describe('toAuthErrorCode', () => {
  it('traduz os códigos do fornecedor para códigos nossos', () => {
    expect(toAuthErrorCode({ code: 'invalid_credentials', status: 400 })).toBe(
      'INVALID_CREDENTIALS',
    );
    // Conta inexistente = credenciais inválidas (sem enumeração de contas).
    expect(toAuthErrorCode({ code: 'user_not_found', status: 404 })).toBe('INVALID_CREDENTIALS');
    expect(toAuthErrorCode({ code: 'mfa_verification_failed', status: 422 })).toBe('INVALID_CODE');
    expect(toAuthErrorCode({ code: 'weak_password', status: 422 })).toBe('WEAK_PASSWORD');
  });

  it('usa o estado HTTP quando o código é desconhecido', () => {
    expect(toAuthErrorCode({ code: 'novo_codigo', status: 429 })).toBe('RATE_LIMITED');
    expect(toAuthErrorCode({ code: undefined, status: 401 })).toBe('NO_SESSION');
    expect(toAuthErrorCode({ code: undefined, status: 500 })).toBe('UNAVAILABLE');
  });
});

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_USERS_PASSWORD } = process.env;

describe.skipIf(!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !DEMO_USERS_PASSWORD)(
  'Supabase Auth (integração, conta DEMO)',
  () => {
    const gateway = () =>
      createSupabaseAuthGateway(
        createClient(SUPABASE_URL ?? '', SUPABASE_PUBLISHABLE_KEY ?? '', {
          auth: { persistSession: false, autoRefreshToken: false },
        }),
      );

    it('password errada: INVALID_CREDENTIALS, sem sessão', async () => {
      const auth = gateway();
      expect(await auth.signInWithPassword('demo.member@republica.cv', 'errada-123456')).toEqual({
        ok: false,
        error: 'INVALID_CREDENTIALS',
      });
      expect(await auth.getAccessToken()).toBeNull();
    });

    it('login, estado MFA (aal1, sem fatores) e saída', async () => {
      const auth = gateway();
      expect(
        await auth.signInWithPassword('demo.member@republica.cv', DEMO_USERS_PASSWORD ?? ''),
      ).toEqual({ ok: true, data: undefined });
      expect(await auth.getAccessToken()).toMatch(/^ey/);
      expect(await auth.mfaStatus()).toEqual({
        ok: true,
        data: { current: 'aal1', next: 'aal1', factors: [] },
      });
      await auth.signOut();
      expect(await auth.getAccessToken()).toBeNull();
    });
  },
);
