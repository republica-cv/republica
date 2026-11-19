import { z } from 'zod';
import { platformSchema } from './account';
import { roleSchema } from './roles';

/**
 * Feature flags (docs/deployment.md): ligar e desligar funcionalidades sem deploy. As
 * regras ficam no servidor; os clientes só recebem o resultado (ligada ou não) para o
 * contexto de quem pede.
 */
export const APP_ENVIRONMENTS = ['development', 'test', 'staging', 'production'] as const;
export const appEnvironmentSchema = z.enum(APP_ENVIRONMENTS);
export type AppEnvironment = z.infer<typeof appEnvironmentSchema>;

/** Chave estável: minúsculas, números, pontos e hífenes (ex.: "pwa.install-prompt"). */
export const flagKeySchema = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/);

/**
 * Regras de ativação, todas opcionais e cumulativas (uma flag ligada sem regras vale para
 * todos). Regras inválidas desligam a flag (falha fechada).
 */
export const flagRulesSchema = z
  .object({
    /** Só nestas plataformas. */
    platforms: z.array(platformSchema).min(1),
    /** Só para quem tem um destes papéis (exige sessão). */
    roles: z.array(roleSchema).min(1),
    /** Só nestes ambientes (ex.: primeiro em staging). */
    environments: z.array(appEnvironmentSchema).min(1),
    /** Percentagem de utilizadores com sessão (0–100), estável para cada pessoa. */
    percentage: z.number().int().min(0).max(100),
  })
  .partial()
  .strict();
export type FlagRules = z.infer<typeof flagRulesSchema>;

export const flagsQuerySchema = z.object({ platform: platformSchema.optional() });

/** O que os clientes recebem: só chave → ligada (nunca regras nem descrições). */
export const flagsResponseSchema = z.object({ flags: z.record(z.string(), z.boolean()) });
export type FlagsResponse = z.infer<typeof flagsResponseSchema>;

/** Gestão no painel (permissão feature_flag:manage). */
export const adminFlagSchema = z.object({
  key: flagKeySchema,
  description: z.string(),
  enabled: z.boolean(),
  rules: flagRulesSchema,
  updatedAt: z.iso.datetime({ offset: true }),
});
export type AdminFlag = z.infer<typeof adminFlagSchema>;

export const flagParamsSchema = z.object({ key: flagKeySchema });

export const updateFlagSchema = z
  .object({ enabled: z.boolean(), rules: flagRulesSchema })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' });
export type UpdateFlag = z.infer<typeof updateFlagSchema>;
