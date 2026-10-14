import { z } from 'zod';
import { idSchema, localeSchema, slugSchema } from './common';
import { roleSchema } from './roles';

/** Contratos das rotas /api/v1/me (conta do próprio utilizador). */

export const PLATFORMS = ['web', 'pwa', 'ios', 'android', 'windows', 'macos', 'linux'] as const;
export const platformSchema = z.enum(PLATFORMS);
export type Platform = z.infer<typeof platformSchema>;

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export const themePreferenceSchema = z.enum(THEME_PREFERENCES);

const isoDateTime = z.iso.datetime({ offset: true });

export const meSchema = z.object({
  id: idSchema,
  profile: z.object({
    displayName: z.string().nullable(),
    bio: z.string().nullable(),
    municipality: z.object({ slug: z.string(), name: z.string() }).nullable(),
  }),
  roles: z.array(
    z.object({
      role: roleSchema,
      scopeRegion: z.string().nullable(),
      scopeMunicipality: z.string().nullable(),
    }),
  ),
  /** Permissões efetivas NESTA sessão (sem MFA, os papéis administrativos não contam). */
  permissions: z.array(z.string()),
  mfa: z.object({
    /** Algum papel exige segundo fator. */
    required: z.boolean(),
    /** Nível desta sessão: aal2 = segundo fator verificado. */
    aal: z.enum(['aal1', 'aal2']),
  }),
  preferences: z.object({
    locale: localeSchema,
    theme: themePreferenceSchema,
    reducedMotion: z.boolean(),
    fontScale: z.number(),
  }),
});
export type Me = z.infer<typeof meSchema>;

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120).nullable(),
    bio: z.string().trim().max(500).nullable(),
    /** Só o concelho (localização aproximada), nunca morada. null para remover. */
    municipality: slugSchema.nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' });
export type UpdateProfile = z.infer<typeof updateProfileSchema>;

export const sessionSchema = z.object({
  id: idSchema,
  /** A sessão que fez este pedido. */
  current: z.boolean(),
  createdAt: isoDateTime,
  lastActiveAt: isoDateTime,
  userAgent: z.string().nullable(),
  aal: z.enum(['aal1', 'aal2']).nullable(),
  device: z.object({ id: idSchema, name: z.string(), platform: platformSchema }).nullable(),
});
export type Session = z.infer<typeof sessionSchema>;

export const deviceSchema = z.object({
  id: idSchema,
  name: z.string(),
  platform: platformSchema,
  appVersion: z.string().nullable(),
  lastSeenAt: isoDateTime,
  current: z.boolean(),
});
export type Device = z.infer<typeof deviceSchema>;

export const registerDeviceSchema = z.object({
  /** Gerado pelo cliente na primeira execução e guardado localmente. */
  id: idSchema,
  platform: platformSchema,
  name: z.string().trim().min(1).max(120),
  appVersion: z.string().max(40).optional(),
});
export type RegisterDevice = z.infer<typeof registerDeviceSchema>;

export const idParamsSchema = z.object({ id: idSchema });

// ───────────────────────── Formulários de autenticação ─────────────────────────

/** Espaços e maiúsculas normalizados ANTES de validar (teclados móveis acrescentam espaços). */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** Password nova: 10 a 72 caracteres (limite do bcrypt). Sem regras de composição (NIST 800-63B). */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72;
export const newPasswordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

export const signInSchema = z.object({
  email: emailSchema,
  // No login não se impõe a política (contas antigas); só limites sensatos.
  password: z.string().min(1).max(PASSWORD_MAX),
});

/** Código de 6 dígitos de uma aplicação autenticadora (TOTP). Aceita espaços. */
export const totpCodeSchema = z
  .string()
  .transform((v) => v.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/));

export const passwordResetRequestSchema = z.object({ email: emailSchema });

export const newPasswordFormSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'mismatch' });
