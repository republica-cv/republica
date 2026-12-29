/**
 * Registo público (ADR-016) com fornecedor, CAPTCHA, email e BD falsos.
 * A integração com o Supabase e a BD reais está em register.integration.test.ts.
 */
import type { Database } from '@republica/database';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountProvider, CreateAccountResult } from './auth/accounts.ts';
import type { CaptchaVerifier } from './auth/captcha.ts';
import type { EmailMessage, EmailSender } from './email/sender.ts';
import { createEmailThrottle } from './routes/v1/register.ts';
import { buildTestApp, testConfig } from './test-helpers.ts';

let outcome: CreateAccountResult | Error;
let sent: EmailMessage[];
let writes: string[];
let failDb: boolean;
let emailFails: boolean;
let accounts: AccountProvider & { remove: ReturnType<typeof vi.fn> };

const captcha: CaptchaVerifier = { verify: async (token) => token === 'ok' };
const email: EmailSender = {
  async send(message) {
    if (emailFails) throw new Error('SMTP em baixo');
    sent.push(message);
  },
};

/** BD falsa: regista as escritas da transação (e pode falhar a meio). */
function fakeDb(): Database {
  const model = (name: string) => ({
    upsert: async () => {
      writes.push(`${name}.upsert`);
      if (failDb && name === 'userPreferences') throw new Error('BD em baixo');
    },
    findFirst: async () => null,
    create: async () => writes.push(`${name}.create`),
  });
  const tx = {
    user: model('user'),
    profile: model('profile'),
    userPreferences: model('userPreferences'),
    userRole: model('userRole'),
    consent: model('consent'),
    auditLog: model('auditLog'),
  };
  return { $transaction: async (fn: (t: unknown) => unknown) => fn(tx) } as unknown as Database;
}

beforeEach(() => {
  outcome = {
    kind: 'created',
    userId: '00000000-0000-4000-8000-0000000000aa',
    tokenHash: 'tok123',
  };
  sent = [];
  writes = [];
  failDb = false;
  emailFails = false;
  accounts = {
    createUnconfirmed: vi.fn(async () => {
      if (outcome instanceof Error) throw outcome;
      return outcome;
    }),
    remove: vi.fn(async () => undefined),
    // Entrar com Google (testado em google-auth.test.ts).
    findByEmail: vi.fn(async () => null),
    createConfirmed: vi.fn(async () => ({ kind: 'exists' as const })),
    confirmEmail: vi.fn(async () => undefined),
    signInToken: vi.fn(async () => 'nao-usado'),
  };
});

const app = (overrides: Partial<Parameters<typeof buildTestApp>[0]> = {}) =>
  buildTestApp({
    db: fakeDb(),
    accounts,
    captcha,
    email,
    config: testConfig({ publicWebUrl: 'https://republica.test' }),
    ...overrides,
  });

const body = {
  email: '  Ana@Exemplo.CV ',
  displayName: 'Ana <script>',
  locale: 'pt-PT',
  acceptTerms: true,
  captchaToken: 'ok',
};
const register = async (server: Awaited<ReturnType<typeof app>>, payload: object = body) =>
  server.inject({ method: 'POST', url: '/api/v1/auth/register', payload });

describe('POST /api/v1/auth/register', () => {
  it('cria a conta por confirmar, guarda os consentimentos e envia a ligação', async () => {
    const res = await register(await app());
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ status: 'check_email' });
    expect(accounts.createUnconfirmed).toHaveBeenCalledWith({
      email: 'ana@exemplo.cv',
      displayName: 'Ana <script>',
    });
    expect(writes).toEqual([
      'user.upsert',
      'profile.upsert',
      'userPreferences.upsert',
      'userRole.create',
      'consent.create',
      'consent.create',
      'auditLog.create',
    ]);
    expect(sent).toHaveLength(1);
    const [message] = sent;
    expect(message?.to).toBe('ana@exemplo.cv');
    expect(message?.subject).toBe('Confirme o seu email na REPÚBLICA');
    expect(message?.text).toContain('https://republica.test/confirmar-email?token=tok123');
    // Nada escrito no formulário entra no email (nem escapado).
    expect(`${message?.text}${message?.html}`).not.toMatch(/Ana|script/);
  });

  it('email já registado: a mesma resposta, e um email a dizê-lo (sem ligação de confirmação)', async () => {
    outcome = { kind: 'exists' };
    const res = await register(await app({}));
    expect([res.statusCode, res.json()]).toEqual([202, { status: 'check_email' }]);
    expect(writes).toEqual([]);
    expect(sent[0]?.subject).toBe('Já tem conta na REPÚBLICA');
    expect(sent[0]?.text).toContain('https://republica.test/recuperar-password');
    expect(sent[0]?.text).not.toContain('confirmar-email');
  });

  it('em inglês: emails e ligações em inglês', async () => {
    outcome = { kind: 'exists' };
    await register(await app(), { ...body, locale: 'en' });
    expect(sent[0]?.subject).toBe('You already have a REPÚBLICA account');
    expect(sent[0]?.text).toContain('https://republica.test/en/entrar');
    outcome = { kind: 'created', userId: 'u2', tokenHash: 'tok456' };
    await register(await app(), { ...body, email: 'outra@x.cv', locale: 'en' });
    expect(sent[1]?.text).toContain('https://republica.test/en/confirmar-email?token=tok456');
  });

  it('CAPTCHA inválido ou em falta: 400 no campo, sem criar nada', async () => {
    const server = await app();
    for (const captchaToken of ['mau', undefined]) {
      const res = await register(server, { ...body, captchaToken });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.details).toEqual([{ path: 'body.captchaToken', issue: 'captcha' }]);
    }
    expect(accounts.createUnconfirmed).not.toHaveBeenCalled();
  });

  it('sem aceitar os termos ou com dados inválidos: 400', async () => {
    const server = await app();
    expect((await register(server, { ...body, acceptTerms: false })).statusCode).toBe(400);
    expect((await register(server, { ...body, email: 'nao-e-email' })).statusCode).toBe(400);
    expect((await register(server, { ...body, displayName: 'A' })).statusCode).toBe(400);
    expect(accounts.createUnconfirmed).not.toHaveBeenCalled();
  });

  it('email recusado pelo fornecedor: 400 no campo email', async () => {
    outcome = { kind: 'invalid_email' };
    const res = await register(await app());
    expect(res.json().error.details).toEqual([{ path: 'body.email', issue: 'invalid' }]);
  });

  it('fornecedor ou email em baixo: 503 (igual exista ou não a conta)', async () => {
    outcome = new Error('rede');
    expect((await register(await app())).statusCode).toBe(503);

    emailFails = true;
    outcome = { kind: 'exists' };
    expect((await register(await app())).statusCode).toBe(503);
    outcome = { kind: 'created', userId: 'u', tokenHash: 't' };
    expect((await register(await app())).statusCode).toBe(503);
  });

  it('a BD falha: desfaz a conta no fornecedor e não envia email', async () => {
    failDb = true;
    const res = await register(await app());
    expect(res.statusCode).toBe(500);
    expect(accounts.remove).toHaveBeenCalledWith('00000000-0000-4000-8000-0000000000aa');
    expect(sent).toEqual([]);
  });

  it('sem configuração (ex.: staging sem Turnstile ou SMTP): 503', async () => {
    for (const missing of [{ accounts: null }, { captcha: null }, { email: null }]) {
      const res = await register(await app(missing));
      expect(res.statusCode).toBe(503);
    }
  });

  it('por defeito, em staging sem Turnstile nem SMTP, o registo fica indisponível', async () => {
    const res = await register(
      await buildTestApp({ db: fakeDb(), accounts, config: testConfig({ appEnv: 'staging' }) }),
    );
    expect(res.statusCode).toBe(503);
    expect(accounts.createUnconfirmed).not.toHaveBeenCalled();
  });
});

describe('limite por endereço', () => {
  it('3 emails por hora para o mesmo endereço; depois, aceita em silêncio', async () => {
    let now = 0;
    const throttle = createEmailThrottle(() => now);
    expect([1, 2, 3, 4].map(() => throttle.allow('a@x.cv'))).toEqual([true, true, true, false]);
    expect(throttle.allow('b@x.cv')).toBe(true);
    now += 60 * 60 * 1000 + 1;
    expect(throttle.allow('a@x.cv')).toBe(true);
  });

  it('na rota: o 4.º pedido recebe a mesma resposta, mas não envia nada', async () => {
    const server = await app();
    for (let i = 0; i < 4; i++) expect((await register(server)).statusCode).toBe(202);
    expect(sent).toHaveLength(3);
    expect(accounts.createUnconfirmed).toHaveBeenCalledTimes(3);
  });

  it('por IP: no máximo 5 pedidos por hora (429)', async () => {
    const server = await app();
    const codes = [];
    for (let i = 0; i < 6; i++) {
      codes.push((await register(server, { ...body, email: `p${i}@x.cv` })).statusCode);
    }
    expect(codes).toEqual([202, 202, 202, 202, 202, 429]);
  });
});

describe('POST /api/v1/auth/password-reset', () => {
  const reset = async (server: Awaited<ReturnType<typeof app>>, payload: object) =>
    server.inject({ method: 'POST', url: '/api/v1/auth/password-reset', payload });

  it('conta confirmada: envia a ligação de uso único, pelo nosso email', async () => {
    accounts.findByEmail = vi.fn(async () => ({ userId: 'u1', confirmed: true }));
    accounts.signInToken = vi.fn(async () => 'tok-ligacao');
    const res = await reset(await app(), { email: ' Ana@Exemplo.CV ', locale: 'pt-PT' });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ status: 'check_email' });
    expect(accounts.signInToken).toHaveBeenCalledWith('ana@exemplo.cv');
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe('ana@exemplo.cv');
    expect(sent[0]?.subject).toBe('Definir uma password nova na REPÚBLICA');
    expect(sent[0]?.text).toContain(
      'https://republica.test/recuperar-password/continuar?token=tok-ligacao',
    );
  });

  it('em inglês: o email e a ligação em inglês', async () => {
    accounts.findByEmail = vi.fn(async () => ({ userId: 'u1', confirmed: true }));
    accounts.signInToken = vi.fn(async () => 'tok');
    await reset(await app(), { email: 'ana@exemplo.cv', locale: 'en' });
    expect(sent[0]?.subject).toBe('Set a new password on REPÚBLICA');
    expect(sent[0]?.text).toContain(
      'https://republica.test/en/recuperar-password/continuar?token=tok',
    );
  });

  it('sem conta ou por confirmar: a mesma resposta, sem enviar nada', async () => {
    const server = await app();
    expect((await reset(server, { email: 'ninguem@x.cv', locale: 'pt-PT' })).statusCode).toBe(202);
    accounts.findByEmail = vi.fn(async () => ({ userId: 'u2', confirmed: false }));
    expect((await reset(server, { email: 'nova@x.cv', locale: 'pt-PT' })).statusCode).toBe(202);
    expect(sent).toEqual([]);
    expect(accounts.signInToken).not.toHaveBeenCalled();
  });

  it('fornecedor ou email em baixo: 503 (a web diz que não foi possível)', async () => {
    accounts.findByEmail = vi.fn(async () => {
      throw new Error('rede');
    });
    expect((await reset(await app(), { email: 'a@x.cv', locale: 'pt-PT' })).statusCode).toBe(503);
    accounts.findByEmail = vi.fn(async () => ({ userId: 'u1', confirmed: true }));
    emailFails = true;
    expect((await reset(await app(), { email: 'b@x.cv', locale: 'pt-PT' })).statusCode).toBe(503);
  });

  it('sem fornecedor ou sem email configurado: 503', async () => {
    expect(
      (await reset(await app({ email: null }), { email: 'a@x.cv', locale: 'pt-PT' })).statusCode,
    ).toBe(503);
  });
});
