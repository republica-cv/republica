import { z } from 'zod';
import { idSchema, slugSchema } from './common';
import { DIASPORA_COUNTRIES } from './membership';

/**
 * Território e Diáspora (entrega 3.3, especificação §22–23): núcleos locais por concelho
 * e comunidades da diáspora por país. **Sem pessoas:** só funções (ex.: "Coordenação") e
 * um email genérico do núcleo ou da comunidade — nunca nomes, contactos pessoais nem a
 * localização de membros. Gerem a equipa e a coordenação regional (`territory:manage`):
 * cada coordenação só os núcleos das suas ilhas; as comunidades são da equipa nacional.
 */

export const TERRITORY_UNIT_STATUSES = ['draft', 'published', 'archived'] as const;
export const territoryUnitStatusSchema = z.enum(TERRITORY_UNIT_STATUSES);
export type TerritoryUnitStatus = z.infer<typeof territoryUnitStatusSchema>;

export const TERRITORY_NAME_MAX = 120;
export const TERRITORY_DESCRIPTION_MAX = 2000;
export const TERRITORY_EMAIL_MAX = 200;
export const TERRITORY_FUNCTION_MAX = 60;
export const TERRITORY_FUNCTIONS_MAX = 10;

const isoDateTime = z.iso.datetime({ offset: true });
const place = z.object({ slug: z.string(), name: z.string() });

// ───────────────────────── Público ─────────────────────────

export const chapterSchema = z.object({
  id: idSchema,
  slug: slugSchema,
  name: z.string(),
  description: z.string().nullable(),
  /** Email genérico do núcleo (nunca pessoal). */
  email: z.string().nullable(),
  /** Funções da equipa, sem nomes. */
  functions: z.array(z.string()),
  municipality: place,
  region: place,
  publishedAt: isoDateTime.nullable(),
  isDemo: z.boolean(),
});
export type Chapter = z.infer<typeof chapterSchema>;
export const chapterListSchema = z.object({ data: z.array(chapterSchema) });
export const chapterListQuerySchema = z.object({
  region: slugSchema.optional(),
  municipality: slugSchema.optional(),
});
export type ChapterListQuery = z.infer<typeof chapterListQuerySchema>;

/** Um núcleo com o que acontece no seu concelho (públicos, sem pessoas). */
export const chapterDetailSchema = chapterSchema.extend({
  events: z.array(
    z.object({ slug: slugSchema, title: z.string(), startsAt: isoDateTime, timeZone: z.string() }),
  ),
  proposals: z.array(z.object({ slug: slugSchema, title: z.string() })),
  opportunities: z.array(z.object({ slug: slugSchema, title: z.string() })),
});
export type ChapterDetail = z.infer<typeof chapterDetailSchema>;

/** O território inteiro: ilhas, concelhos e quantos núcleos há em cada um. */
export const territorySummarySchema = z.object({
  regions: z.array(
    place.extend({
      chapters: z.number().int(),
      municipalities: z.array(place.extend({ chapters: z.number().int() })),
    }),
  ),
  diaspora: z.object({ communities: z.number().int(), countries: z.array(z.string()) }),
});
export type TerritorySummary = z.infer<typeof territorySummarySchema>;

export const communitySchema = z.object({
  id: idSchema,
  slug: slugSchema,
  /** País (ISO 3166-1 alfa-2). */
  country: z.string().length(2),
  name: z.string(),
  description: z.string().nullable(),
  email: z.string().nullable(),
  functions: z.array(z.string()),
  publishedAt: isoDateTime.nullable(),
  isDemo: z.boolean(),
});
export type Community = z.infer<typeof communitySchema>;
export const communityListSchema = z.object({ data: z.array(communitySchema) });
export const communityListQuerySchema = z.object({
  country: z.enum(DIASPORA_COUNTRIES).optional(),
});
export type CommunityListQuery = z.infer<typeof communityListQuerySchema>;

// ───────────────────────── Gestão (territory:manage) ─────────────────────────

/** Funções sem repetições (só o nome da função, nunca de pessoas). */
const functionsSchema = z
  .array(z.string().trim().min(1).max(TERRITORY_FUNCTION_MAX))
  .max(TERRITORY_FUNCTIONS_MAX)
  .refine((list) => new Set(list.map((f) => f.toLowerCase())).size === list.length, {
    message: 'Funções repetidas.',
  });

const unitFields = {
  name: z.string().trim().min(1).max(TERRITORY_NAME_MAX),
  description: z.string().trim().max(TERRITORY_DESCRIPTION_MAX),
  email: z.email().max(TERRITORY_EMAIL_MAX),
  functions: functionsSchema,
};

export const chapterCreateSchema = z.object({
  ...unitFields,
  /** Concelho (slug). */
  municipality: slugSchema,
  description: unitFields.description.optional(),
  email: unitFields.email.nullable().optional(),
  functions: unitFields.functions.default([]),
});
export type ChapterCreate = z.input<typeof chapterCreateSchema>;

export const chapterUpdateSchema = z
  .object({ ...unitFields, municipality: slugSchema, email: unitFields.email.nullable() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' });
export type ChapterUpdate = z.infer<typeof chapterUpdateSchema>;

export const communityCreateSchema = z.object({
  ...unitFields,
  country: z.enum(DIASPORA_COUNTRIES),
  description: unitFields.description.optional(),
  email: unitFields.email.nullable().optional(),
  functions: unitFields.functions.default([]),
});
export type CommunityCreate = z.input<typeof communityCreateSchema>;

export const communityUpdateSchema = z
  .object({
    ...unitFields,
    country: z.enum(DIASPORA_COUNTRIES),
    email: unitFields.email.nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' });
export type CommunityUpdate = z.infer<typeof communityUpdateSchema>;

const adminFields = {
  status: territoryUnitStatusSchema,
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
};
export const adminChapterSchema = chapterSchema.extend(adminFields);
export type AdminChapter = z.infer<typeof adminChapterSchema>;
export const adminChapterListSchema = z.object({ data: z.array(adminChapterSchema) });
export const adminCommunitySchema = communitySchema.extend(adminFields);
export type AdminCommunity = z.infer<typeof adminCommunitySchema>;
export const adminCommunityListSchema = z.object({ data: z.array(adminCommunitySchema) });
export const adminTerritoryListQuerySchema = z.object({
  status: territoryUnitStatusSchema.optional(),
});
