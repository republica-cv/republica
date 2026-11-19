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
export type RegisterResponse = z.infer<typeof registerResponseSchema>;
