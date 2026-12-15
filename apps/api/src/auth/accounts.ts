import { randomBytes } from 'node:crypto';

/**
 * Contas no fornecedor de autenticação (ADR-016). Interface própria para o registo não
 * depender do Supabase (ADR-002): outro fornecedor só tem de implementar estes métodos.
 */
export type CreateAccountResult =
  /** Conta criada (ou ainda por confirmar): token para a ligação de confirmação. */
  | { kind: 'created'; userId: string; tokenHash: string }
  /** Já existe uma conta confirmada com este email. */
  | { kind: 'exists' }
  /** O fornecedor recusa o endereço (ex.: domínio inválido). */
  | { kind: 'invalid_email' };

export interface AccountProvider {
  /**
   * Cria a conta por confirmar, sem password conhecida (define-se depois de confirmar).
   * Se já existir por confirmar, devolve um token novo (o anterior deixa de valer).
   */
  createUnconfirmed(input: { email: string; displayName: string }): Promise<CreateAccountResult>;
  /** Desfaz uma criação (ex.: a BD falhou a seguir). */
  remove(userId: string): Promise<void>;

  // ── Entrar com Google (ADR-017): o email já foi confirmado pela Google. ──

  /** A conta com este email (exato, sem distinguir maiúsculas), ou null. */
  findByEmail(email: string): Promise<{ userId: string; confirmed: boolean } | null>;
  /** Cria a conta já confirmada, sem password conhecida (pode definir uma depois). */
  createConfirmed(input: {
    email: string;
    displayName: string;
  }): Promise<{ kind: 'created'; userId: string } | { kind: 'exists' }>;
  /** Marca o email como confirmado (conta criada pelo formulário e nunca confirmada). */
  confirmEmail(userId: string): Promise<void>;
  /**
   * Token de uso único para abrir a sessão de uma conta existente. Nunca é enviado por
   * email: a web troca-o logo por uma sessão (cookies httpOnly).
   */
  signInToken(email: string): Promise<string>;
}

export class AccountProviderError extends Error {
  constructor(readonly status: number) {
    super(`Fornecedor de autenticação respondeu ${status}`);
    this.name = 'AccountProviderError';
  }
}

const EXISTS_CODES = new Set(['email_exists', 'user_already_exists']);
const INVALID_EMAIL_CODES = new Set(['email_address_invalid', 'email_address_not_authorized']);

/**
 * Supabase Auth (GoTrue), API de administração com a chave secreta (só no servidor).
 * `generate_link` cria a conta por confirmar e devolve o token, sem enviar email: o email
 * é nosso (texto traduzido, fornecedor próprio).
 */
export function createSupabaseAccountProvider(options: {
  url: string;
  secretKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): AccountProvider {
  const http = options.fetch ?? fetch;
  const headers = {
    apikey: options.secretKey,
    authorization: `Bearer ${options.secretKey}`,
    'content-type': 'application/json',
  };
  const signal = () => AbortSignal.timeout(options.timeoutMs ?? 10_000);

  return {
    async createUnconfirmed({ email, displayName }) {
      const res = await http(`${options.url}/auth/v1/admin/generate_link`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type: 'signup',
          email,
          // Aleatória e nunca guardada: ninguém a conhece. A pessoa escolhe a sua depois de
          // confirmar o email (o fornecedor exige uma password para criar a conta).
          password: randomBytes(32).toString('base64url'),
          data: { display_name: displayName },
        }),
        signal: signal(),
      });
      const body = (await res.json().catch(() => ({}))) as {
        id?: unknown;
        hashed_token?: unknown;
        error_code?: unknown;
        code?: unknown;
      };
      if (res.ok && typeof body.id === 'string' && typeof body.hashed_token === 'string') {
        return { kind: 'created', userId: body.id, tokenHash: body.hashed_token };
      }
      const code = typeof body.error_code === 'string' ? body.error_code : String(body.code ?? '');
      if (res.status === 422 && EXISTS_CODES.has(code)) return { kind: 'exists' };
      if (INVALID_EMAIL_CODES.has(code)) return { kind: 'invalid_email' };
      throw new AccountProviderError(res.status);
    },

    async remove(userId) {
      const res = await http(`${options.url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers,
        signal: signal(),
      });
      if (!res.ok && res.status !== 404) throw new AccountProviderError(res.status);
    },

    async findByEmail(email) {
      const wanted = email.trim().toLowerCase();
      // O filtro procura por parte do email; confirma-se a igualdade exata a seguir.
      const url = new URL(`${options.url}/auth/v1/admin/users`);
      url.searchParams.set('filter', wanted);
      url.searchParams.set('per_page', '50');
      const res = await http(url, { headers, signal: signal() });
      if (!res.ok) throw new AccountProviderError(res.status);
      const body = (await res.json()) as {
        users?: { id?: unknown; email?: unknown; email_confirmed_at?: unknown }[];
      };
      const user = (body.users ?? []).find(
        (u) => typeof u.email === 'string' && u.email.toLowerCase() === wanted,
      );
      return user && typeof user.id === 'string'
        ? { userId: user.id, confirmed: typeof user.email_confirmed_at === 'string' }
        : null;
    },

    async createConfirmed({ email, displayName }) {
      const res = await http(`${options.url}/auth/v1/admin/users`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email,
          email_confirm: true,
          // Aleatória e nunca guardada (o fornecedor exige uma): entra-se com o Google,
          // ou define-se uma password própria pela recuperação.
          password: randomBytes(32).toString('base64url'),
          user_metadata: { display_name: displayName },
        }),
        signal: signal(),
      });
      const body = (await res.json().catch(() => ({}))) as {
        id?: unknown;
        error_code?: unknown;
        code?: unknown;
      };
      if (res.ok && typeof body.id === 'string') return { kind: 'created', userId: body.id };
      const code = typeof body.error_code === 'string' ? body.error_code : String(body.code ?? '');
      if (res.status === 422 && EXISTS_CODES.has(code)) return { kind: 'exists' };
      throw new AccountProviderError(res.status);
    },

    async confirmEmail(userId) {
      const res = await http(`${options.url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ email_confirm: true }),
        signal: signal(),
      });
      if (!res.ok) throw new AccountProviderError(res.status);
    },

    async signInToken(email) {
      const res = await http(`${options.url}/auth/v1/admin/generate_link`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ type: 'magiclink', email }),
        signal: signal(),
      });
      const body = (await res.json().catch(() => ({}))) as { hashed_token?: unknown };
      if (!res.ok || typeof body.hashed_token !== 'string') {
        throw new AccountProviderError(res.status);
      }
      return body.hashed_token;
    },
  };
}
