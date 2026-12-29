import { z } from 'zod';
import { emailSchema } from './account';
import { localeSchema } from './common';

/**
 * Registo público de contas (ADR-016): a conta é criada pela API (Turnstile, limites,
 * consentimentos) e só fica ativa depois de confirmar o email. A password escolhe-se
 * **depois** da confirmação: só quem controla o email a define (evita que alguém
 * registe primeiro o email de outra pessoa com uma password sua).
 */

/**
 * Versão dos textos de termos e privacidade aceites no registo (fica em `consents`).
 * Provisória até haver textos aprovados por jurista: mudar a versão quando o texto mudar.
 */
export const LEGAL_TEXT_VERSION = '2026-11-provisorio';

export const registerSchema = z.object({
  email: emailSchema,
  displayName: z.string().trim().min(2).max(120),
  /** Idioma dos emails e da interface por defeito. */
  locale: localeSchema,
  /** Termos e política de privacidade (obrigatório). */
  acceptTerms: z.literal(true),
  /** Token do Turnstile (Cloudflare). Obrigatório em staging e produção. */
  captchaToken: z.string().min(1).max(2048).optional(),
});
export type Register = z.infer<typeof registerSchema>;

/**
 * Resposta sempre igual, exista ou não uma conta com aquele email (não revela quem está
 * registado). Se já existir, a pessoa recebe um email a dizê-lo.
 */
export const registerResponseSchema = z.object({ status: z.literal('check_email') });

/**
 * Recuperar a password: o email sai da nossa API (como o do registo), com uma ligação de uso
 * único. Resposta sempre igual, exista ou não a conta.
 */
export const passwordResetSchema = z.object({ email: emailSchema, locale: localeSchema });
export type PasswordReset = z.infer<typeof passwordResetSchema>;
export type RegisterResponse = z.infer<typeof registerResponseSchema>;

// ───────────────────────── Entrar com Google (ADR-017) ─────────────────────────

/**
 * Regresso da Google ao site: a web envia à API o código (só serve uma vez), a prova PKCE,
 * o endereço de regresso usado e o `nonce`. A API troca o código com a chave secreta (que
 * só ela tem) e confirma a identidade e o email verificado.
 */
export const googleSignInSchema = z.object({
  code: z.string().min(1).max(2048),
  codeVerifier: z.string().min(43).max(128),
  redirectUri: z.url({ protocol: /^https?$/ }),
  nonce: z.string().min(16).max(128),
  locale: localeSchema,
});
export type GoogleSignIn = z.infer<typeof googleSignInSchema>;

/** Conta nova com Google: aceitar os termos (com o bilhete curto que a API emitiu). */
export const googleSignUpSchema = z.object({
  ticket: z.string().min(1).max(4096),
  displayName: z.string().trim().min(2).max(120),
  locale: localeSchema,
  acceptTerms: z.literal(true),
});
export type GoogleSignUp = z.infer<typeof googleSignUpSchema>;

/**
 * `signed_in`: token de uso único para a web abrir a sessão (nunca vai para o navegador).
 * `needs_terms`: ainda não há conta; a web mostra o nome e pede a aceitação dos termos.
 */
export const googleAuthResponseSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('signed_in'), token: z.string().min(1) }),
  z.object({
    status: z.literal('needs_terms'),
    ticket: z.string().min(1),
    email: z.string(),
    displayName: z.string(),
  }),
]);
export type GoogleAuthResponse = z.infer<typeof googleAuthResponseSchema>;
