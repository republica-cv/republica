/**
 * Autenticação de ponta a ponta contra o Supabase real (contas DEMO do seed).
 * Ignorado sem SUPABASE_URL / chaves / DEMO_USERS_PASSWORD (ex.: CI sem secrets).
 * Cada teste usa sessões novas; as sessões criadas são terminadas no fim.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createPrismaClient, type Database } from '@republica/database';
import { meSchema, sessionSchema } from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { App } from './app.ts';
import { buildApp } from './app.ts';
import { loadConfig } from './config/env.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const { DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_USERS_PASSWORD } = process.env;
const enabled = Boolean(
  DATABASE_URL && SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && DEMO_USERS_PASSWORD,
);

interface Login {
  accessToken: string;
  sessionId: string;
}

async function login(email: string): Promise<Login> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY ?? '', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_USERS_PASSWORD }),
  });
  if (!res.ok) throw new Error(`login falhou para ${email}: ${res.status}`);
  const { access_token } = (await res.json()) as { access_token: string };
  const payload = JSON.parse(Buffer.from(access_token.split('.')[1] ?? '', 'base64url').toString());
  return { accessToken: access_token, sessionId: payload.session_id };
}

describe.skipIf(!enabled)('autenticação (integração com Supabase)', () => {
  let db: Database;
  let app: App;
  const created: Login[] = [];
  const as = (l: Login) => ({ authorization: `Bearer ${l.accessToken}` });

  beforeAll(async () => {
    db = createPrismaClient(DATABASE_URL ?? '');
    app = await buildApp({
      db,
      config: loadConfig({
        ...process.env,
        APP_ENV: 'test',
        LOG_LEVEL: 'silent',
        RATE_LIMIT_MAX: '1000',
      }),
    });
  });

  afterAll(async () => {
    // Terminar as sessões criadas pelos testes que ainda existam.
    for (const l of created) {
      await app.inject({
        method: 'DELETE',
        url: `/api/v1/me/sessions/${l.sessionId}`,
        headers: as(l),
      });
    }
    await app.close();
    await db.$disconnect();
  });

  async function newLogin(email: string) {
    const l = await login(email);
    created.push(l);
    return l;
  }

  it('/me devolve a conta, os papéis da BD e as permissões efetivas', async () => {
    const member = await newLogin('demo.member@republica.cv');
    const res = await app.inject({ url: '/api/v1/me', headers: as(member) });
    expect(res.statusCode).toBe(200);
    const me = meSchema.parse(res.json());
    expect(me.profile.displayName).toBe('[DEMO] Daniel Membro');
    expect(me.roles.map((r) => r.role)).toEqual(expect.arrayContaining(['MEMBER', 'USER']));
    expect(me.permissions).toContain('proposal:create');
  });

  it('EDITOR sem segundo fator: o papel administrativo não conta e /me indica MFA obrigatório', async () => {
    const editor = await newLogin('demo.editor@republica.cv');
    const me = meSchema.parse(
      (await app.inject({ url: '/api/v1/me', headers: as(editor) })).json(),
    );
    expect(me.mfa).toEqual({ required: true, aal: 'aal1' });
    expect(me.permissions).not.toContain('proposal:publish');
  });

  it('sem token ou com token adulterado: 401', async () => {
    expect((await app.inject('/api/v1/me')).statusCode).toBe(401);
    const member = await newLogin('demo.member@republica.cv');
    const tampered = `${member.accessToken.slice(0, -4)}AAAA`;
    const res = await app.inject({
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${tampered}` },
    });
    expect(res.statusCode).toBe(401);
  });

  it('lista sessões, marca a atual e termina outra sessão de imediato', async () => {
    const phone = await newLogin('demo.user@republica.cv');
    const laptop = await newLogin('demo.user@republica.cv');

    const list = z
      .object({ data: z.array(sessionSchema) })
      .parse((await app.inject({ url: '/api/v1/me/sessions', headers: as(laptop) })).json());
    expect(list.data.find((s) => s.id === laptop.sessionId)?.current).toBe(true);
    expect(list.data.some((s) => s.id === phone.sessionId)).toBe(true);

    const revoke = await app.inject({
      method: 'DELETE',
      url: `/api/v1/me/sessions/${phone.sessionId}`,
      headers: as(laptop),
    });
    expect(revoke.statusCode).toBe(204);

    // O token do telemóvel ainda não expirou, mas a sessão foi terminada: rejeitado já.
    const after = await app.inject({ url: '/api/v1/me', headers: as(phone) });
    expect(after.statusCode).toBe(401);
    expect(after.json().error.details).toEqual([{ path: 'session', issue: 'revoked' }]);

    const audit = await db.auditLog.findFirst({
      where: { action: 'session.revoke', entityId: phone.sessionId },
    });
    expect(audit?.actorId).toBe('00000000-0000-4000-8000-000000000005');
  });

  it('não permite terminar sessões de outra pessoa', async () => {
    const member = await newLogin('demo.member@republica.cv');
    const other = await newLogin('demo.user@republica.cv');
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/me/sessions/${other.sessionId}`,
      headers: as(member),
    });
    expect(res.statusCode).toBe(404);
    expect((await app.inject({ url: '/api/v1/me', headers: as(other) })).statusCode).toBe(200);
  });

  it('regista um dispositivo e liga-o à sessão; outra conta não o pode reutilizar', async () => {
    const member = await newLogin('demo.member@republica.cv');
    const deviceId = crypto.randomUUID();
    const register = await app.inject({
      method: 'POST',
      url: '/api/v1/me/devices',
      headers: as(member),
      payload: { id: deviceId, platform: 'web', name: 'Teste de integração' },
    });
    expect(register.statusCode).toBe(200);
    expect(register.json()).toMatchObject({ id: deviceId, current: true });

    const intruder = await newLogin('demo.user@republica.cv');
    const steal = await app.inject({
      method: 'POST',
      url: '/api/v1/me/devices',
      headers: as(intruder),
      payload: { id: deviceId, platform: 'web', name: 'Roubado' },
    });
    expect(steal.statusCode).toBe(409);

    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/v1/me/devices/${deviceId}`,
      headers: as(member),
    });
    expect(remove.statusCode).toBe(200);
    expect(remove.json().revokedSessions).toBe(1);
    expect((await app.inject({ url: '/api/v1/me', headers: as(member) })).statusCode).toBe(401);
    await db.device.delete({ where: { id: deviceId } });
  });

  it('edita o próprio perfil (concelho por slug; slug inexistente recusado)', async () => {
    const member = await newLogin('demo.member@republica.cv');
    const ok = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me/profile',
      headers: as(member),
      payload: { municipality: 'mosteiros' },
    });
    expect(ok.statusCode).toBe(200);
    expect(meSchema.parse(ok.json()).profile.municipality?.slug).toBe('mosteiros');

    const bad = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me/profile',
      headers: as(member),
      payload: { municipality: 'lisboa' },
    });
    expect(bad.statusCode).toBe(400);

    await app.inject({
      method: 'PATCH',
      url: '/api/v1/me/profile',
      headers: as(member),
      payload: { municipality: 'sao-filipe' },
    });
  });
});
