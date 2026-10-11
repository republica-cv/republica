import { PrismaPg } from '@prisma/adapter-pg';
import type { PoolConfig } from 'pg';
import { PrismaClient } from './generated/prisma/client.ts';
import { SUPABASE_ROOT_CA } from './supabase-ca.ts';

export interface DatabaseSslOptions {
  /**
   * `verify` (por defeito): TLS com verificação do servidor contra `ca`.
   * `disable`: só para Postgres local em desenvolvimento ou testes (nunca em produção).
   */
  mode?: 'verify' | 'disable';
  /** Certificado(s) PEM da CA. Por defeito, a CA do Supabase. Num VPS próprio, a CA desse servidor. */
  ca?: string;
}

export function buildPoolConfig(
  connectionString: string,
  ssl: DatabaseSslOptions = {},
): PoolConfig {
  // `pgbouncer=true` é uma indicação para o Prisma; o driver `pg` não a conhece.
  const url = new URL(connectionString);
  url.searchParams.delete('pgbouncer');

  if (ssl.mode === 'disable') {
    return { connectionString: url.toString(), ssl: false };
  }
  return {
    connectionString: url.toString(),
    ssl: { ca: ssl.ca ?? SUPABASE_ROOT_CA, rejectUnauthorized: true },
  };
}

/**
 * Cria um cliente Prisma. A API usa o Transaction pooler (DATABASE_URL);
 * as migrações usam o Session pooler (DIRECT_URL, via prisma.config.ts).
 */
export function createPrismaClient(connectionString: string, ssl?: DatabaseSslOptions) {
  return new PrismaClient({ adapter: new PrismaPg(buildPoolConfig(connectionString, ssl)) });
}

export type Database = ReturnType<typeof createPrismaClient>;
