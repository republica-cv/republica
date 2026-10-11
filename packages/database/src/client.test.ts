import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildPoolConfig, SUPABASE_ROOT_CA_PATH } from './client.ts';

const URL_WITH_PGBOUNCER =
  'postgresql://postgres.ref:pa%40ss@aws-1-eu-central-1.pooler.supabase.com:6543/postgres?pgbouncer=true';

describe('buildPoolConfig', () => {
  it('remove o parâmetro pgbouncer (só o Prisma o conhece)', () => {
    const config = buildPoolConfig(URL_WITH_PGBOUNCER);
    expect(config.connectionString).not.toContain('pgbouncer');
    expect(config.connectionString).toContain('pa%40ss');
  });

  it('usa TLS com verificação do servidor por defeito', () => {
    const { ssl } = buildPoolConfig(URL_WITH_PGBOUNCER);
    expect(ssl).toMatchObject({ rejectUnauthorized: true });
    expect(typeof ssl === 'object' && ssl.ca).toContain('BEGIN CERTIFICATE');
  });

  it('aceita uma CA própria (ex.: VPS, ADR-002)', () => {
    const { ssl } = buildPoolConfig(URL_WITH_PGBOUNCER, { ca: 'CA-PROPRIA' });
    expect(ssl).toEqual({ ca: 'CA-PROPRIA', rejectUnauthorized: true });
  });

  it('só desliga o TLS quando pedido explicitamente', () => {
    expect(buildPoolConfig(URL_WITH_PGBOUNCER, { mode: 'disable' }).ssl).toBe(false);
  });
});

describe('CA do Supabase', () => {
  const cert = new X509Certificate(readFileSync(SUPABASE_ROOT_CA_PATH));

  it('é a "Supabase Root 2021 CA", autoassinada', () => {
    expect(cert.subject).toContain('CN=Supabase Root 2021 CA');
    expect(cert.issuer).toBe(cert.subject);
  });

  it('tem a impressão digital fixada (deteta substituições do ficheiro)', () => {
    expect(cert.fingerprint256).toBe(
      '80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA',
    );
  });

  it('ainda está dentro da validade', () => {
    expect(new Date(cert.validTo).getTime()).toBeGreaterThan(Date.now());
  });
});
