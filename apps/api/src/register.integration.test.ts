/**
 * Registo contra o Supabase Auth e a BD reais (desenvolvimento): conta de teste com um
 * endereço .invalid (nenhum email sai: o envio é simulado), confirmada pelo Supabase como
 * a web fará, e apagada no fim (no fornecedor e na BD).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createPrismaClient, type Database } from '@republica/database';
import { LEGAL_TEXT_VERSION } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import { createSupabaseAccountProvider } from './auth/accounts.ts';
import { noCaptcha } from './auth/captcha.ts';
import type { EmailMessage } from './email/sender.ts';
import { buildTestApp, testConfig } from './test-helpers.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const { DATABASE_URL, SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY } = process.env;
const configured = Boolean(
  DATABASE_URL && SUPABASE_URL && SUPABASE_SECRET_KEY && SUPABASE_PUBLISHABLE_KEY,
);

describe.skipIf(!configured)('registo (integração)', () => {
  let db: Database;
  let app: App;
  const url = (SUPABASE_URL ?? '').replace(/\/$/, '');
  const accounts = createSupabaseAccountProvider({ url, secretKey: SUPABASE_SECRET_KEY ?? '' });
  const address = `registo-integracao-${Date.now()}@republica.invalid`;
  const sent: EmailMessage[] = [];
  let userId = '';

  const register = (displayName: string) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: address, displayName, locale: 'pt-PT', acceptTerms: true },
    });
  const tokenOf = (message: EmailMessage | undefined) =>
    new URL(
      /https?:\/\/\S+token_hash\S+/.exec(message?.text ?? '')?.[0] ?? 'http://x',
    ).searchParams.get('token_hash');
  /** Como a web fará na ligação do email (verifyOtp com o token_hash). */
  const verify = (tokenHash: string) =>
    fetch(`${url}/auth/v1/verify`, {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY ?? '', 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'signup', token_hash: tokenHash }),
    });
  const authUser = async () =>
    (
      await db.$queryRaw<{ id: string; confirmed: boolean }[]>`
        select id::text, email_confirmed_at is not null as confirmed
        from auth.users where email = ${address}`
    )[0];

  beforeAll(async () => {
    db = createPrismaClient(DATABASE_URL ?? '');
    app = await buildTestApp({
      db,
      accounts,
      captcha: noCaptcha,
      email: { send: async (m) => void sent.push(m) },
      config: testConfig({ publicWebUrl: 'http://localhost:3010' }),
    });
  });

  afterAll(async () => {
    const id = userId || (await authUser())?.id;
    if (id) {
      await accounts.remove(id);
      await db.user.deleteMany({ where: { id } });
    }
    await app.close();
    await db.$disconnect();
  });

  it('cria a conta por confirmar, com perfil, papel USER, consentimentos e auditoria', async () => {
    const res = await register('[DEMO] Registo de teste');
    expect([res.statusCode, res.json()]).toEqual([202, { status: 'check_email' }]);
    const user = await authUser();
    expect(user?.confirmed).toBe(false);
    userId = user?.id ?? '';

    const local = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        profile: { select: { displayName: true } },
        roles: { select: { roleKey: true } },
        consents: { select: { type: true, textVersion: true } },
      },
    });
    expect(local.profile?.displayName).toBe('[DEMO] Registo de teste');
    expect(local.roles.map((r) => r.roleKey)).toEqual(['USER']);
    expect(local.consents.map((c) => `${c.type}:${c.textVersion}`).sort()).toEqual([
      `privacy:${LEGAL_TEXT_VERSION}`,
      `terms:${LEGAL_TEXT_VERSION}`,
    ]);
    expect(await db.auditLog.count({ where: { action: 'user.register', entityId: userId } })).toBe(
      1,
    );
    expect(tokenOf(sent[0])).toBeTruthy();
  });

  it('pedir de novo: mesma conta, ligação nova (a anterior deixa de valer), sem duplicados', async () => {
    const first = tokenOf(sent[0]);
    await register('[DEMO] Registo de teste 2');
    const second = tokenOf(sent[1]);
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    expect((await authUser())?.id).toBe(userId);
    expect(await db.consent.count({ where: { userId } })).toBe(2);
    expect((await verify(first ?? '')).ok).toBe(false);

    // A ligação nova confirma a conta (é o que a web faz ao abrir a ligação).
    const confirmed = await verify(second ?? '');
    expect(confirmed.ok).toBe(true);
    expect((await authUser())?.confirmed).toBe(true);
  });

  it('com a conta confirmada: a mesma resposta e o email "já tem conta"', async () => {
    const res = await register('[DEMO] Outra pessoa');
    expect([res.statusCode, res.json()]).toEqual([202, { status: 'check_email' }]);
    expect(sent[2]?.subject).toBe('Já tem conta na REPÚBLICA');
    // O nome não muda numa conta já confirmada.
    const profile = await db.profile.findUnique({
      where: { userId },
      select: { displayName: true },
    });
    expect(profile?.displayName).toBe('[DEMO] Registo de teste 2');
  });
});
