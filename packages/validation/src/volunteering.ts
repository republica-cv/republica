import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { pageSchema } from './content';
import { diasporaCountrySchema } from './membership';

/**
 * Voluntariado com matching (entrega 2.10, especificação §15). Qualquer conta se regista
 * como voluntária (áreas, competências, disponibilidade, concelho ou país da diáspora); a
 * equipa e a coordenação local criam oportunidades (`volunteer:manage`, no seu território).
 * O perfil nunca é público: quem gere uma oportunidade só recebe nome, email e concelho de
 * quem se candidata, com consentimento. Localização só ao nível do concelho.
 */

export const VOLUNTEER_AREAS = [
  'communication',
  'design',
  'technology',
  'research',
  'legal',
  'events',
  'audiovisual',
  'organization',
  'translation',
  'education',
  'community',
] as const;
export const volunteerAreaSchema = z.enum(VOLUNTEER_AREAS);
export type VolunteerArea = z.infer<typeof volunteerAreaSchema>;

export const VOLUNTEER_AVAILABILITIES = ['weekday_daytime', 'weekday_evening', 'weekend'] as const;
export const volunteerAvailabilitySchema = z.enum(VOLUNTEER_AVAILABILITIES);
export type VolunteerAvailability = z.infer<typeof volunteerAvailabilitySchema>;

export const VOLUNTEER_OPPORTUNITY_STATUSES = ['draft', 'open', 'closed'] as const;
export const volunteerOpportunityStatusSchema = z.enum(VOLUNTEER_OPPORTUNITY_STATUSES);
export type VolunteerOpportunityStatus = z.infer<typeof volunteerOpportunityStatusSchema>;

export const VOLUNTEER_APPLICATION_STATUSES = ['pending', 'accepted', 'declined'] as const;
export const volunteerApplicationStatusSchema = z.enum(VOLUNTEER_APPLICATION_STATUSES);
export type VolunteerApplicationStatus = z.infer<typeof volunteerApplicationStatusSchema>;

export const VOLUNTEER_SKILL_MAX = 40;
export const VOLUNTEER_SKILLS_MAX = 10;
export const VOLUNTEER_NOTE_MAX = 500;
export const OPPORTUNITY_TITLE_MAX = 200;
export const OPPORTUNITY_DESCRIPTION_MAX = 4000;
export const OPPORTUNITY_SPOTS_MAX = 1000;
export const APPLICATION_MESSAGE_MAX = 500;

const isoDateTime = z.iso.datetime({ offset: true });
const territorySchema = z.object({ slug: z.string(), name: z.string() }).nullable();

/** Lista sem repetidos. */
const unique = <T extends z.ZodType>(item: T) =>
  z
    .array(item)
    .refine((list) => new Set(list).size === list.length, { message: 'Valores repetidos.' });

/** Competências: etiquetas curtas, sem repetidas (sem contar maiúsculas). */
export const volunteerSkillsSchema = z
  .array(z.string().trim().min(2).max(VOLUNTEER_SKILL_MAX))
  .max(VOLUNTEER_SKILLS_MAX)
  .refine((list) => new Set(list.map((s) => s.toLocaleLowerCase('pt'))).size === list.length, {
    message: 'Competências repetidas.',
  });

// ───────────────────────── O meu perfil ─────────────────────────

export const volunteerProfileSchema = z.object({
  areas: z.array(volunteerAreaSchema),
  skills: z.array(z.string()),
  availability: z.array(volunteerAvailabilitySchema),
  remote: z.boolean(),
  municipality: territorySchema,
  diasporaCountry: z.string().nullable(),
  note: z.string().nullable(),
  /** Recebe avisos de oportunidades compatíveis. */
  suggestions: z.boolean(),
  updatedAt: isoDateTime,
});
export type VolunteerProfile = z.infer<typeof volunteerProfileSchema>;
export const myVolunteerSchema = z.object({ profile: volunteerProfileSchema.nullable() });

export const volunteerProfileInputSchema = z
  .object({
    areas: unique(volunteerAreaSchema).min(1),
    skills: volunteerSkillsSchema.default([]),
    availability: unique(volunteerAvailabilitySchema).min(1),
    remote: z.boolean().default(false),
    /** Concelho (slug) em Cabo Verde. */
    municipality: slugSchema.nullable().optional(),
    diasporaCountry: diasporaCountrySchema.nullable().optional(),
    note: z.string().trim().max(VOLUNTEER_NOTE_MAX).optional(),
    suggestions: z.boolean().default(true),
  })
  .refine((v) => !(v.municipality && v.diasporaCountry), {
    path: ['diasporaCountry'],
    message: 'Um concelho ou um país da diáspora, não os dois.',
  });
export type VolunteerProfileInput = z.input<typeof volunteerProfileInputSchema>;

// ───────────────────────── Oportunidades ─────────────────────────

export const opportunitySchema = z.object({
  id: idSchema,
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  areas: z.array(volunteerAreaSchema),
  skills: z.array(z.string()),
  availability: z.array(volunteerAvailabilitySchema),
  remote: z.boolean(),
  /** null: nacional (ou só à distância). */
  municipality: territorySchema,
  spots: z.number().int().nullable(),
  /** Datas (AAAA-MM-DD). */
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  status: z.enum(['open', 'closed']),
  publishedAt: isoDateTime,
  isDemo: z.boolean(),
  /** Só com sessão: a minha candidatura. */
  me: z.object({ status: volunteerApplicationStatusSchema.nullable() }).nullable(),
});
export type Opportunity = z.infer<typeof opportunitySchema>;
export const opportunityPageSchema = pageSchema(opportunitySchema);
export const opportunityListQuerySchema = paginationQuerySchema.extend({
  area: volunteerAreaSchema.optional(),
  municipality: slugSchema.optional(),
  /** Só as que se podem fazer à distância. */
  remote: z.enum(['true', 'false']).optional(),
});
export type OpportunityListQuery = z.infer<typeof opportunityListQuerySchema>;
export const opportunityParamsSchema = z.object({ slug: slugSchema });

/** Porque se sugere: o que coincide com o meu perfil (nunca a localização de ninguém). */
export const matchReasonsSchema = z.object({
  areas: z.array(volunteerAreaSchema),
  skills: z.array(z.string()),
  availability: z.array(volunteerAvailabilitySchema),
  place: z.enum(['same_municipality', 'same_island', 'remote']).nullable(),
});
export type MatchReasons = z.infer<typeof matchReasonsSchema>;
export const opportunityMatchSchema = z.object({
  opportunity: opportunitySchema,
  score: z.number().int().min(1),
  reasons: matchReasonsSchema,
});
export type OpportunityMatch = z.infer<typeof opportunityMatchSchema>;
export const opportunityMatchListSchema = z.object({ data: z.array(opportunityMatchSchema) });

// ───────────────────────── Candidaturas ─────────────────────────

export const applicationCreateSchema = z.object({
  opportunityId: idSchema,
  message: z.string().trim().max(APPLICATION_MESSAGE_MAX).optional(),
  /** Aceito partilhar o meu nome, email e concelho com quem gere a oportunidade. */
  consent: z.literal(true),
});
export type ApplicationCreate = z.infer<typeof applicationCreateSchema>;

export const myApplicationSchema = z.object({
  opportunity: z.object({
    id: idSchema,
    slug: z.string(),
    title: z.string(),
    status: z.enum(['open', 'closed']),
  }),
  status: volunteerApplicationStatusSchema,
  message: z.string().nullable(),
  createdAt: isoDateTime,
  decidedAt: isoDateTime.nullable(),
});
export type MyApplication = z.infer<typeof myApplicationSchema>;
export const myApplicationListSchema = z.object({ data: z.array(myApplicationSchema) });

// ───────────────────────── Gestão (volunteer:manage) ─────────────────────────

const dateSchema = z.iso.date();

function datesInOrder(
  v: { startsOn?: string | null | undefined; endsOn?: string | null | undefined },
  ctx: z.RefinementCtx,
) {
  if (v.startsOn && v.endsOn && v.endsOn < v.startsOn) {
    ctx.addIssue({ code: 'custom', path: ['endsOn'], message: 'Termina depois de começar.' });
  }
}

const opportunityFields = {
  title: z.string().trim().min(1).max(OPPORTUNITY_TITLE_MAX),
  description: z.string().trim().min(1).max(OPPORTUNITY_DESCRIPTION_MAX),
  areas: unique(volunteerAreaSchema).min(1),
  skills: volunteerSkillsSchema.default([]),
  availability: unique(volunteerAvailabilitySchema).default([]),
  remote: z.boolean().default(false),
  /** Concelho (slug); vazio: nacional. Quem coordena um território só cria lá. */
  municipality: slugSchema.nullable().optional(),
  spots: z.number().int().min(1).max(OPPORTUNITY_SPOTS_MAX).nullable().optional(),
  startsOn: dateSchema.nullable().optional(),
  endsOn: dateSchema.nullable().optional(),
};

export const opportunityCreateSchema = z.object(opportunityFields).superRefine(datesInOrder);
export type OpportunityCreate = z.input<typeof opportunityCreateSchema>;

export const opportunityUpdateSchema = z
  .object({
    title: opportunityFields.title,
    description: opportunityFields.description,
    areas: unique(volunteerAreaSchema).min(1),
    skills: volunteerSkillsSchema,
    availability: unique(volunteerAvailabilitySchema),
    remote: z.boolean(),
    municipality: slugSchema.nullable(),
    spots: z.number().int().min(1).max(OPPORTUNITY_SPOTS_MAX).nullable(),
    startsOn: dateSchema.nullable(),
    endsOn: dateSchema.nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' })
  .superRefine(datesInOrder);
export type OpportunityUpdate = z.infer<typeof opportunityUpdateSchema>;

export const adminOpportunitySchema = opportunitySchema
  .omit({ status: true, me: true, publishedAt: true })
  .extend({
    status: volunteerOpportunityStatusSchema,
    applications: z.object({
      pending: z.number().int().min(0),
      accepted: z.number().int().min(0),
      declined: z.number().int().min(0),
    }),
    /** Quando se avisaram os voluntários compatíveis (null: ainda não). */
    notifiedAt: isoDateTime.nullable(),
    publishedAt: isoDateTime.nullable(),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  });
export type AdminOpportunity = z.infer<typeof adminOpportunitySchema>;
export const adminOpportunityPageSchema = pageSchema(adminOpportunitySchema);
export const adminOpportunityListQuerySchema = paginationQuerySchema.extend({
  status: volunteerOpportunityStatusSchema.optional(),
});

/** Candidatura vista por quem gere: só o que a pessoa aceitou partilhar. */
export const adminApplicationSchema = z.object({
  id: idSchema,
  displayName: z.string().nullable(),
  email: z.string().nullable(),
  municipality: z.string().nullable(),
  diasporaCountry: z.string().nullable(),
  message: z.string().nullable(),
  status: volunteerApplicationStatusSchema,
  createdAt: isoDateTime,
  decidedAt: isoDateTime.nullable(),
});
export type AdminApplication = z.infer<typeof adminApplicationSchema>;
export const adminApplicationListSchema = z.object({ data: z.array(adminApplicationSchema) });

/** Avisar os voluntários compatíveis: quantos receberam o aviso (nunca quem). */
export const notifyMatchesResultSchema = z.object({ notified: z.number().int().min(0) });
