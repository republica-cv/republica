import { z } from 'zod';
import { DEFAULT_LOCALE, LOCALES, MACHINE_LOCALES } from './constants';

export { DEFAULT_LOCALE, LOCALES, MACHINE_LOCALES };
export type { Locale, MachineLocale } from './constants';

/** Identificadores: UUID em todas as entidades (docs/database.md). */
export const idSchema = z.uuid();
export type Id = z.infer<typeof idSchema>;

/** Slug estável para URLs: minúsculas, números e hífenes. */
export const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export type Slug = z.infer<typeof slugSchema>;

/** Schemas dos idiomas (as listas vivem em ./constants, sem Zod). */
export const localeSchema = z.enum(LOCALES);

/** Paginação por cursor (docs/api.md). */
export const PAGE_LIMIT_DEFAULT = 20;
export const PAGE_LIMIT_MAX = 100;
export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(PAGE_LIMIT_MAX).default(PAGE_LIMIT_DEFAULT),
  cursor: z.string().min(1).optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** Visibilidade de conteúdo (CMS, especificação §41). */
export const VISIBILITIES = ['public', 'members', 'restricted', 'private'] as const;
export const visibilitySchema = z.enum(VISIBILITIES);
export type Visibility = z.infer<typeof visibilitySchema>;

export const machineLocaleSchema = z.enum(MACHINE_LOCALES);

/** Estado de uma tradução automática devolvida pela API. */
export const machineTranslationSchema = z.object({
  locale: machineLocaleSchema,
  provider: z.literal('google'),
  /** `partial`/`unavailable`: parte ou todo o texto ficou em português (ex.: limite diário). */
  status: z.enum(['translated', 'partial', 'unavailable']),
});
export type MachineTranslationInfo = z.infer<typeof machineTranslationSchema>;
