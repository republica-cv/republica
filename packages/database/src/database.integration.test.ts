/**
 * Testes contra a base de dados real (Supabase de desenvolvimento).
 * São ignorados quando DIRECT_URL não existe (ex.: CI sem secrets).
 * Tudo o que escreve corre dentro de uma transação anulada no fim: não deixa dados.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildPoolConfig } from './client.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const connectionString = process.env.DIRECT_URL;

describe.skipIf(!connectionString)('base de dados (integração)', () => {
  let client: pg.Client;

  beforeAll(async () => {
    client = new pg.Client(buildPoolConfig(connectionString ?? ''));
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  /** Executa `fn` dentro de uma transação que é sempre anulada. */
  async function inRolledBackTransaction(fn: () => Promise<void>) {
    await client.query('BEGIN');
    try {
      await fn();
    } finally {
      await client.query('ROLLBACK');
    }
  }

  it('a ligação usa TLS', async () => {
    const socket = (
      client as unknown as { connection: { stream: { encrypted?: boolean; authorized?: boolean } } }
    ).connection.stream;
    expect(socket.encrypted).toBe(true);
    expect(socket.authorized).toBe(true);
  });

  it('todas as tabelas públicas têm RLS ativo', async () => {
    const { rows } = await client.query<{ tablename: string; rowsecurity: boolean }>(
      `select tablename, rowsecurity from pg_tables
       where schemaname = 'public' and tablename <> '_prisma_migrations'`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(24);
    expect(rows.filter((r) => !r.rowsecurity).map((r) => r.tablename)).toEqual([]);
  });

  it('os papéis públicos do Supabase (anon, authenticated) não têm acesso a nenhuma tabela', async () => {
    const { rows } = await client.query<{ role: string; tablename: string }>(
      `select r.role, t.tablename
       from pg_tables t cross join (values ('anon'), ('authenticated')) as r(role)
       where t.schemaname = 'public'
         and exists (select 1 from pg_roles where rolname = r.role)
         and (has_table_privilege(r.role, format('public.%I', t.tablename), 'SELECT')
           or has_table_privilege(r.role, format('public.%I', t.tablename), 'INSERT')
           or has_table_privilege(r.role, format('public.%I', t.tablename), 'UPDATE')
           or has_table_privilege(r.role, format('public.%I', t.tablename), 'DELETE'))`,
    );
    expect(rows).toEqual([]);
  });

  describe('audit_logs é só de acrescento', () => {
    const insertLog = async () => {
      const { rows } = await client.query<{ id: string }>(
        `insert into audit_logs (action, entity_type, entity_id, after)
         values ('test.action', 'test', 'x', '{"ok":true}') returning id`,
      );
      return rows[0]?.id ?? '';
    };

    it('permite inserir', async () => {
      await inRolledBackTransaction(async () => {
        expect(await insertLog()).toMatch(/^[0-9a-f-]{36}$/);
      });
    });

    it.each([
      ['UPDATE', `update audit_logs set action = 'alterado' where id = $1`],
      ['DELETE', `delete from audit_logs where id = $1`],
    ])('recusa %s', async (_op, sql) => {
      await inRolledBackTransaction(async () => {
        const id = await insertLog();
        await client.query('SAVEPOINT tentativa');
        await expect(client.query(sql, [id])).rejects.toThrow(/só de acrescento/);
        await client.query('ROLLBACK TO SAVEPOINT tentativa');
      });
    });

    it('recusa TRUNCATE', async () => {
      await inRolledBackTransaction(async () => {
        await expect(client.query('truncate audit_logs')).rejects.toThrow(/só de acrescento/);
      });
    });

    it('permite anonimizar o autor (direito ao apagamento) sem alterar mais nada', async () => {
      await inRolledBackTransaction(async () => {
        const { rows } = await client.query<{ id: string }>(
          `insert into audit_logs (actor_id, action, entity_type)
           values ('00000000-0000-4000-8000-000000000001', 'test.action', 'test') returning id`,
        );
        const id = rows[0]?.id;
        await client.query('SAVEPOINT a');
        await client.query('update audit_logs set actor_id = null where id = $1', [id]);
        await client.query('SAVEPOINT b');
        await expect(
          client.query(`update audit_logs set actor_id = null, action = 'x' where id = $1`, [id]),
        ).rejects.toThrow(/só de acrescento/);
        await client.query('ROLLBACK TO SAVEPOINT b');
      });
    });
  });

  it('tem as 9 ilhas habitadas e os 22 concelhos de Cabo Verde', async () => {
    const { rows } = await client.query<{ regions: number; municipalities: number }>(
      `select (select count(*)::int from regions) as regions,
              (select count(*)::int from municipalities) as municipalities`,
    );
    expect(rows[0]).toEqual({ regions: 9, municipalities: 22 });
  });

  it('todas as migrações registadas terminaram com sucesso', async () => {
    const { rows } = await client.query<{ pending: number }>(
      `select count(*)::int as pending from _prisma_migrations where finished_at is null`,
    );
    expect(rows[0]?.pending).toBe(0);
  });
});
