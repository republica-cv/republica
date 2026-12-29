import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { pageSchema } from './content';

/**
 * Sondagens (nível 2 de voto, docs/voting.md, entrega 2.6): pergunta rápida com resultado
 * indicativo, nunca vinculativo. Quem participou e o que respondeu guardam-se sem ligação
 * entre si. Fecham sozinhas na data de fecho; os resultados, por defeito, só se mostram
 * depois de fechar.
 */

export const POLL_STATUSES = ['draft', 'published'] as const;
export const pollStatusSchema = z.enum(POLL_STATUSES);
export type PollStatus = z.infer<typeof pollStatusSchema>;

/**
 * Quem responde (3B.7): qualquer conta, os filiados e simpatizantes da organização dona, ou
 * só os filiados. As da plataforma são sempre para qualquer conta.
 */
export const POLL_AUDIENCES = ['everyone', 'supporters', 'members'] as const;
export const pollAudienceSchema = z.enum(POLL_AUDIENCES);
export type PollAudience = z.infer<typeof pollAudienceSchema>;

/**
 * Quem vê a pergunta e os resultados (3B.7): qualquer pessoa, ou só quem pode responder (e a
 * equipa da organização). As da plataforma são sempre públicas.
 */
export const POLL_VISIBILITIES = ['public', 'internal'] as const;
export const pollVisibilitySchema = z.enum(POLL_VISIBILITIES);
export type PollVisibility = z.infer<typeof pollVisibilitySchema>;

/** A organização dona (null: a plataforma). */
export const pollOwnerSchema = z.object({ slug: z.string(), name: z.string() }).nullable();

export const POLL_RESULTS_VISIBILITIES = ['after_close', 'after_answer'] as const;
export const pollResultsVisibilitySchema = z.enum(POLL_RESULTS_VISIBILITIES);
export type PollResultsVisibility = z.infer<typeof pollResultsVisibilitySchema>;

/** Fase calculada pela hora do servidor: aberta até à data de fecho, fechada depois. */
export const POLL_PHASES = ['open', 'closed'] as const;
export const pollPhaseSchema = z.enum(POLL_PHASES);
export type PollPhase = z.infer<typeof pollPhaseSchema>;

export const POLL_QUESTION_MAX = 200;
export const POLL_DESCRIPTION_MAX = 1000;
export const POLL_OPTION_MAX = 120;
export const POLL_OPTIONS_MIN = 2;
export const POLL_OPTIONS_MAX = 10;
/** Ao publicar, a sondagem fica aberta pelo menos 1 hora e no máximo 1 ano. */
export const POLL_MIN_DURATION_MS = 60 * 60 * 1000;
export const POLL_MAX_DURATION_MS = 365 * 24 * 60 * 60 * 1000;

// ───────────────────────── Público ─────────────────────────

export const pollOptionSchema = z.object({ id: idSchema, label: z.string() });
export type PollOption = z.infer<typeof pollOptionSchema>;

/** Contagem por opção (só quando os resultados são visíveis para quem pede). */
export const pollResultsSchema = z.object({
  options: z.array(z.object({ optionId: idSchema, count: z.number().int().min(0) })),
});
export type PollResults = z.infer<typeof pollResultsSchema>;

/** Situação de quem pede (só com sessão). */
export const pollMeSchema = z.object({
  participated: z.boolean(),
  /** false: quem pede não está no público da sondagem (filiados, ou filiados e simpatizantes). */
  eligible: z.boolean(),
});
export type PollMe = z.infer<typeof pollMeSchema>;

export const pollSchema = z.object({
  id: idSchema,
  question: z.string(),
  description: z.string().nullable(),
  organization: pollOwnerSchema,
  audience: pollAudienceSchema,
  visibility: pollVisibilitySchema,
  resultsVisibility: pollResultsVisibilitySchema,
  /** 1 = escolha única. */
  maxChoices: z.number().int().min(1),
  options: z.array(pollOptionSchema),
  phase: pollPhaseSchema,
  publishedAt: z.iso.datetime({ offset: true }),
  closesAt: z.iso.datetime({ offset: true }),
  /** Quantas pessoas participaram (pública, também enquanto está aberta). */
  participants: z.number().int().min(0),
  /** null: os resultados ainda não são visíveis para quem pede. */
  results: pollResultsSchema.nullable(),
  /** null: sem sessão. */
  me: pollMeSchema.nullable(),
});
export type Poll = z.infer<typeof pollSchema>;

export const pollPageSchema = pageSchema(pollSchema);
export const pollListQuerySchema = paginationQuerySchema.extend({
  phase: pollPhaseSchema.default('open'),
  /** As de uma organização; sem ela, as da plataforma. */
  organization: slugSchema.optional(),
});
export type PollListQuery = z.infer<typeof pollListQuerySchema>;

/** Responder: as opções escolhidas (distintas; no máximo `maxChoices`). */
export const pollAnswerSchema = z.object({
  optionIds: z
    .array(idSchema)
    .min(1)
    .max(POLL_OPTIONS_MAX)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Opções repetidas.' }),
});
export type PollAnswer = z.infer<typeof pollAnswerSchema>;

// ───────────────────────── Gestão (poll:manage) ─────────────────────────

const questionSchema = z.string().trim().min(1).max(POLL_QUESTION_MAX);
const descriptionSchema = z.string().trim().max(POLL_DESCRIPTION_MAX);
const optionLabelsSchema = z
  .array(z.string().trim().min(1).max(POLL_OPTION_MAX))
  .min(POLL_OPTIONS_MIN)
  .max(POLL_OPTIONS_MAX)
  .refine(
    (labels) => new Set(labels.map((l) => l.toLocaleLowerCase('pt'))).size === labels.length,
    {
      message: 'Opções repetidas.',
    },
  );

const pollFields = {
  question: questionSchema,
  /** Vazio retira a descrição. */
  description: descriptionSchema.optional(),
  audience: pollAudienceSchema.default('everyone'),
  visibility: pollVisibilitySchema.default('public'),
  resultsVisibility: pollResultsVisibilitySchema.default('after_close'),
  maxChoices: z.number().int().min(1).max(POLL_OPTIONS_MAX).default(1),
  /** Pode ficar por definir no rascunho; é obrigatória para publicar. */
  closesAt: z.iso.datetime({ offset: true }).nullable().optional(),
  options: optionLabelsSchema,
};

const choicesFitOptions = (v: {
  maxChoices?: number | undefined;
  options?: string[] | undefined;
}) => v.maxChoices === undefined || v.options === undefined || v.maxChoices <= v.options.length;
const choicesIssue = { message: 'Mais escolhas do que opções.', path: ['maxChoices'] };

export const pollCreateSchema = z.object(pollFields).refine(choicesFitOptions, choicesIssue);
export type PollCreate = z.input<typeof pollCreateSchema>;

/** Só rascunhos se editam. `options` substitui a lista inteira. */
export const pollUpdateSchema = z
  .object({
    question: questionSchema,
    description: descriptionSchema,
    audience: pollAudienceSchema,
    visibility: pollVisibilitySchema,
    resultsVisibility: pollResultsVisibilitySchema,
    maxChoices: z.number().int().min(1).max(POLL_OPTIONS_MAX),
    closesAt: z.iso.datetime({ offset: true }).nullable(),
    options: optionLabelsSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' })
  .refine(choicesFitOptions, choicesIssue);
export type PollUpdate = z.infer<typeof pollUpdateSchema>;

/** Fase no painel: o rascunho ainda não abriu. */
export const ADMIN_POLL_PHASES = ['draft', ...POLL_PHASES] as const;

export const adminPollSchema = z.object({
  id: idSchema,
  question: z.string(),
  description: z.string().nullable(),
  status: pollStatusSchema,
  phase: z.enum(ADMIN_POLL_PHASES),
  audience: pollAudienceSchema,
  visibility: pollVisibilitySchema,
  resultsVisibility: pollResultsVisibilitySchema,
  maxChoices: z.number().int().min(1),
  options: z.array(pollOptionSchema),
  closesAt: z.iso.datetime({ offset: true }).nullable(),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  participants: z.number().int().min(0),
  /** Também no painel, só depois de fechar (ninguém vê resultados parciais por ser admin). */
  results: pollResultsSchema.nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type AdminPoll = z.infer<typeof adminPollSchema>;

export const adminPollPageSchema = pageSchema(adminPollSchema);
export const adminPollListQuerySchema = paginationQuerySchema.extend({
  phase: z.enum(ADMIN_POLL_PHASES).optional(),
});
export type AdminPollListQuery = z.infer<typeof adminPollListQuerySchema>;
