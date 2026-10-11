import type { Database } from '@republica/database';

/**
 * Sessões do fornecedor de autenticação (ADR-004). Implementação Supabase: lê e apaga
 * diretamente `auth.sessions`. Apagar a sessão invalida o refresh token e, como a API
 * confirma a sessão em cada pedido, o access token deixa de funcionar de imediato.
 * Num VPS com Supabase self-hosted funciona igual; com outro fornecedor, troca-se este módulo.
 */
export interface AuthSessionRecord {
  id: string;
  createdAt: Date;
  lastActiveAt: Date;
  userAgent: string | null;
  aal: 'aal1' | 'aal2' | null;
}

export interface AuthSessionStore {
  isActive(sessionId: string, userId: string): Promise<boolean>;
  list(userId: string): Promise<AuthSessionRecord[]>;
  /** Devolve os ids efetivamente revogados. */
  revoke(userId: string, sessionIds: string[]): Promise<string[]>;
}

export function createSupabaseSessionStore(db: Database): AuthSessionStore {
  return {
    async isActive(sessionId, userId) {
      const rows = await db.$queryRaw<{ ok: number }[]>`
        select 1 as ok from auth.sessions
        where id = ${sessionId}::uuid and user_id = ${userId}::uuid
          and (not_after is null or not_after > now())
        limit 1`;
      return rows.length > 0;
    },

    async list(userId) {
      const rows = await db.$queryRaw<
        {
          id: string;
          created_at: Date;
          last_active_at: Date;
          user_agent: string | null;
          aal: string | null;
        }[]
      >`
        select id, created_at, coalesce(refreshed_at, updated_at, created_at) as last_active_at,
               user_agent, aal::text as aal
        from auth.sessions
        where user_id = ${userId}::uuid and (not_after is null or not_after > now())
        order by coalesce(refreshed_at, updated_at, created_at) desc`;
      return rows.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        lastActiveAt: r.last_active_at,
        userAgent: r.user_agent,
        aal: r.aal === 'aal1' || r.aal === 'aal2' ? r.aal : null,
      }));
    },

    async revoke(userId, sessionIds) {
      if (sessionIds.length === 0) return [];
      const rows = await db.$queryRaw<{ id: string }[]>`
        delete from auth.sessions
        where user_id = ${userId}::uuid and id = any(${sessionIds}::uuid[])
        returning id`;
      return rows.map((r) => r.id);
    },
  };
}
