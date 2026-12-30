import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { pageSchema } from './content';
import { POLL_AUDIENCES, pollAudienceSchema, pollOwnerSchema, pollVisibilitySchema } from './polls';

/**
 * Quem se inscreve num evento (3B.8, como nas sondagens): qualquer conta, os filiados e
 * simpatizantes da organização dona, ou só os filiados. Os da plataforma são para qualquer
 * conta e públicos.
 */
export const EVENT_AUDIENCES = POLL_AUDIENCES;
export const eventAudienceSchema = pollAudienceSchema;
export type EventAudience = z.infer<typeof eventAudienceSchema>;

/**
 * Eventos e agenda (entrega 2.9, especificação §21). Só a equipa cria eventos (no painel,
 * `event:manage`); a inscrição é por conta, com público escolhido por evento (qualquer
 * conta ou só membros) e capacidade opcional. O local é público (o espaço do evento),
 * nunca a localização de pessoas.
 */

export const EVENT_FORMATS = ['in_person', 'online', 'hybrid'] as const;
export const eventFormatSchema = z.enum(EVENT_FORMATS);
export type EventFormat = z.infer<typeof eventFormatSchema>;

export const EVENT_STATUSES = ['draft', 'published', 'cancelled'] as const;
export const eventStatusSchema = z.enum(EVENT_STATUSES);
export type EventStatus = z.infer<typeof eventStatusSchema>;

/** Na agenda: os que vêm aí (ainda não acabaram) ou os que já passaram. */
export const EVENT_WHEN = ['upcoming', 'past'] as const;

/**
 * Situação das inscrições, calculada pela hora do servidor: abertas, esgotadas, fechadas
 * (passou a hora limite), o evento já acabou, ou foi cancelado.
 */
export const EVENT_REGISTRATION_STATES = ['open', 'full', 'closed', 'ended', 'cancelled'] as const;
export const eventRegistrationStateSchema = z.enum(EVENT_REGISTRATION_STATES);
export type EventRegistrationState = z.infer<typeof eventRegistrationStateSchema>;

export const EVENT_TITLE_MAX = 200;
export const EVENT_SUMMARY_MAX = 300;
export const EVENT_DESCRIPTION_MAX = 8000;
export const EVENT_VENUE_MAX = 200;
export const EVENT_ADDRESS_MAX = 300;
export const EVENT_STREAM_URL_MAX = 500;
export const EVENT_CAPACITY_MAX = 100_000;
export const EVENT_CANCEL_REASON_MAX = 500;
/** Um evento dura no máximo 14 dias (um encontro, não uma campanha). */
export const EVENT_MAX_DURATION_MS = 14 * 24 * 60 * 60 * 1000;
export const EVENT_DEFAULT_TIME_ZONE = 'Atlantic/Cape_Verde';

const isoDateTime = z.iso.datetime({ offset: true });

/** Fuso horário IANA que o sistema conhece (ex.: Atlantic/Cape_Verde, Europe/Lisbon). */
export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// ───────────────────────── Público ─────────────────────────

/** Situação de quem pede (só com sessão). */
export const eventMeSchema = z.object({
  registered: z.boolean(),
  eligible: z.boolean(),
  /** Porque não se pode inscrever: fora do público (filiados, ou filiados e simpatizantes). */
  reason: z.enum(['members_only']).nullable(),
});
export type EventMe = z.infer<typeof eventMeSchema>;

export const eventSchema = z.object({
  id: idSchema,
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  description: z.string().nullable(),
  format: eventFormatSchema,
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  /** As horas mostram-se neste fuso (o do evento). */
  timeZone: z.string(),
  venue: z.string().nullable(),
  address: z.string().nullable(),
  municipality: z.object({ slug: z.string(), name: z.string() }).nullable(),
  /** Transmissão (https). */
  streamUrl: z.string().nullable(),
  /** Lugares; null: sem limite. */
  capacity: z.number().int().nullable(),
  /** Quantas pessoas estão inscritas (só a contagem é pública). */
  registered: z.number().int().min(0),
  /** null: sem limite. */
  spotsLeft: z.number().int().min(0).nullable(),
  /** A organização dona (null: a plataforma). */
  organization: pollOwnerSchema,
  audience: eventAudienceSchema,
  visibility: pollVisibilitySchema,
  registrationClosesAt: isoDateTime.nullable(),
  registration: eventRegistrationStateSchema,
  status: z.enum(['published', 'cancelled']),
  cancelReason: z.string().nullable(),
  cancelledAt: isoDateTime.nullable(),
  isDemo: z.boolean(),
  me: eventMeSchema.nullable(),
});
/** Evento da agenda (não confundir com o `Event` do DOM). */
export type AgendaEvent = z.infer<typeof eventSchema>;

export const eventPageSchema = pageSchema(eventSchema);
export const eventListQuerySchema = paginationQuerySchema.extend({
  when: z.enum(EVENT_WHEN).default('upcoming'),
  /** Só os deste concelho (slug). */
  municipality: slugSchema.optional(),
  /** Os de uma organização; sem ela, os da plataforma. */
  organization: slugSchema.optional(),
});
export type EventListQuery = z.infer<typeof eventListQuerySchema>;
export const eventParamsSchema = z.object({ slug: slugSchema });

/** Os meus eventos (inscrições): os que vêm aí ou os que passaram. */
export const myEventListQuerySchema = paginationQuerySchema.extend({
  when: z.enum(EVENT_WHEN).default('upcoming'),
});
export type MyEventListQuery = z.infer<typeof myEventListQuerySchema>;

/** Depois de me inscrever ou de cancelar a inscrição. */
export const eventRegistrationSchema = z.object({
  registered: z.boolean(),
  registeredCount: z.number().int().min(0),
  spotsLeft: z.number().int().min(0).nullable(),
});
export type EventRegistrationResult = z.infer<typeof eventRegistrationSchema>;

// ───────────────────────── Gestão (event:manage) ─────────────────────────

const httpsUrlSchema = z.url({ protocol: /^https$/ }).max(EVENT_STREAM_URL_MAX);
const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .refine(isTimeZone, { message: 'Fuso horário desconhecido.' });

/** Datas coerentes e local quando é presencial (os campos que vieram). */
function eventIssues(
  v: {
    format?: EventFormat | undefined;
    startsAt?: string | undefined;
    endsAt?: string | undefined;
    venue?: string | null | undefined;
    registrationClosesAt?: string | null | undefined;
  },
  ctx: z.RefinementCtx,
) {
  if (v.startsAt && v.endsAt) {
    const duration = Date.parse(v.endsAt) - Date.parse(v.startsAt);
    if (duration <= 0) {
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'Termina depois de começar.' });
    } else if (duration > EVENT_MAX_DURATION_MS) {
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'No máximo 14 dias.' });
    }
  }
  if (
    v.registrationClosesAt &&
    v.endsAt &&
    Date.parse(v.registrationClosesAt) > Date.parse(v.endsAt)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['registrationClosesAt'],
      message: 'As inscrições fecham antes de o evento acabar.',
    });
  }
  if (v.format && v.format !== 'online' && v.venue !== undefined && !v.venue) {
    ctx.addIssue({ code: 'custom', path: ['venue'], message: 'Indique o local.' });
  }
}

const eventFields = {
  title: z.string().trim().min(1).max(EVENT_TITLE_MAX),
  summary: z.string().trim().max(EVENT_SUMMARY_MAX).optional(),
  description: z.string().trim().max(EVENT_DESCRIPTION_MAX).optional(),
  format: eventFormatSchema.default('in_person'),
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  timeZone: timeZoneSchema.default(EVENT_DEFAULT_TIME_ZONE),
  venue: z.string().trim().max(EVENT_VENUE_MAX).optional(),
  address: z.string().trim().max(EVENT_ADDRESS_MAX).optional(),
  /** Concelho (slug). */
  municipality: slugSchema.nullable().optional(),
  streamUrl: httpsUrlSchema.nullable().optional(),
  capacity: z.number().int().min(1).max(EVENT_CAPACITY_MAX).nullable().optional(),
  audience: eventAudienceSchema.default('everyone'),
  visibility: pollVisibilitySchema.default('public'),
  registrationClosesAt: isoDateTime.nullable().optional(),
};

export const eventCreateSchema = z
  .object(eventFields)
  .superRefine((v, ctx) => eventIssues({ ...v, venue: v.venue ?? '' }, ctx));
export type EventCreate = z.input<typeof eventCreateSchema>;

/**
 * Editar um rascunho ou um evento publicado (cancelado: CONFLICT). Num evento publicado,
 * mudar a hora ou o local avisa quem se inscreveu. Texto vazio retira o campo opcional.
 */
export const eventUpdateSchema = z
  .object({
    title: eventFields.title,
    summary: z.string().trim().max(EVENT_SUMMARY_MAX),
    description: z.string().trim().max(EVENT_DESCRIPTION_MAX),
    format: eventFormatSchema,
    startsAt: isoDateTime,
    endsAt: isoDateTime,
    timeZone: timeZoneSchema,
    venue: z.string().trim().max(EVENT_VENUE_MAX),
    address: z.string().trim().max(EVENT_ADDRESS_MAX),
    municipality: slugSchema.nullable(),
    streamUrl: httpsUrlSchema.nullable(),
    capacity: z.number().int().min(1).max(EVENT_CAPACITY_MAX).nullable(),
    audience: eventAudienceSchema,
    visibility: pollVisibilitySchema,
    registrationClosesAt: isoDateTime.nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' })
  .superRefine(eventIssues);
export type EventUpdate = z.infer<typeof eventUpdateSchema>;

export const eventCancelSchema = z.object({
  /** Fica visível no evento e vai no aviso a quem se inscreveu. */
  reason: z.string().trim().min(3).max(EVENT_CANCEL_REASON_MAX),
});
export type EventCancel = z.infer<typeof eventCancelSchema>;

export const adminEventSchema = eventSchema
  .omit({ status: true, me: true, organization: true })
  .extend({
    status: eventStatusSchema,
    publishedAt: isoDateTime.nullable(),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  });
export type AdminEvent = z.infer<typeof adminEventSchema>;
export const adminEventPageSchema = pageSchema(adminEventSchema);
export const adminEventListQuerySchema = paginationQuerySchema.extend({
  status: eventStatusSchema.optional(),
});
export type AdminEventListQuery = z.infer<typeof adminEventListQuerySchema>;

/** Inscrições de um evento (painel): só o nome público e a hora da inscrição. */
export const eventAttendeeSchema = z.object({
  displayName: z.string().nullable(),
  registeredAt: isoDateTime,
});
export type EventAttendee = z.infer<typeof eventAttendeeSchema>;
export const eventAttendeePageSchema = pageSchema(eventAttendeeSchema);
