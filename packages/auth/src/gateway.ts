/**
 * Interface de autenticação usada pelas apps (ADR-004). Nenhuma app chama o
 * fornecedor diretamente: trocar de fornecedor = escrever outra implementação.
 *
 * Erros são devolvidos como códigos nossos (nunca mensagens do fornecedor),
 * traduzidos na UI por `auth.errors.<código>`.
 */

export const AUTH_ERROR_CODES = [
  /** Email ou password errados (nunca se diz qual: evita enumeração de contas). */
  'INVALID_CREDENTIALS',
  'EMAIL_NOT_CONFIRMED',
  'INVALID_CODE',
  'CODE_EXPIRED',
  'WEAK_PASSWORD',
  'SAME_PASSWORD',
  'RATE_LIMITED',
  /** Sem sessão (expirou ou foi terminada). */
  'NO_SESSION',
  'UNAVAILABLE',
] as const;
export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

export type AuthResult<T = void> = { ok: true; data: T } | { ok: false; error: AuthErrorCode };

export type AssuranceLevel = 'aal1' | 'aal2';

export interface MfaStatus {
  /** Nível da sessão atual. */
  current: AssuranceLevel;
  /** aal2 quando o utilizador tem um segundo fator verificado. */
  next: AssuranceLevel;
  /** Fatores TOTP verificados. */
  factors: { id: string; createdAt: string }[];
}

export interface TotpEnrollment {
  factorId: string;
  /** Imagem SVG do código QR (data URI). */
  qrCode: string;
  /** Segredo para introdução manual na aplicação autenticadora. */
  secret: string;
  /** Endereço otpauth:// (no telemóvel, abre diretamente a aplicação autenticadora). */
  uri: string;
}

export interface AuthGateway {
  signInWithPassword(email: string, password: string): Promise<AuthResult>;
  /** Termina a sessão neste dispositivo. */
  signOut(): Promise<void>;
  /** Token de acesso atual (renovado se necessário), para chamar a API. */
  getAccessToken(): Promise<string | null>;

  mfaStatus(): Promise<AuthResult<MfaStatus>>;
  /** Inicia a ativação de TOTP (remove tentativas anteriores por concluir). */
  enrollTotp(): Promise<AuthResult<TotpEnrollment>>;
  /** Verifica um código TOTP: conclui a ativação ou eleva a sessão para aal2. */
  verifyTotp(factorId: string, code: string): Promise<AuthResult>;

  /** Envia o email de recuperação. Responde sempre igual, exista ou não a conta. */
  requestPasswordReset(email: string, redirectTo: string): Promise<AuthResult>;
  /** Troca o código do email de recuperação por uma sessão. */
  exchangeCode(code: string): Promise<AuthResult>;
  /**
   * Confirma o email de uma conta nova com o token da ligação (ADR-016) e abre a sessão,
   * para a pessoa escolher a password. O token só serve uma vez.
   */
  confirmEmail(token: string): Promise<AuthResult>;
  /**
   * Abre a sessão com o token de uso único que a API devolve ao entrar com Google
   * (ADR-017). Só no servidor da web (o token nunca vai para o navegador).
   */
  signInWithLinkToken?(token: string): Promise<AuthResult>;
  updatePassword(password: string): Promise<AuthResult>;
}
