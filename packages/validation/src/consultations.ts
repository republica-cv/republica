import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { pageSchema } from './content';
import {
  ADMIN_POLL_PHASES,
  pollAudienceSchema,
  pollOwnerSchema,
  pollPhaseSchema,
  pollResultsVisibilitySchema,
  pollStatusSchema,
  pollVisibilitySchema,
  type PollAudience,
} from './polls';

/**
 * Consultas (nível 3 de voto, docs/voting.md, entrega 2.7): questionário estruturado sobre
 * uma proposta (escolha, escala de 1 a 5, comentário), com resultado indicativo. Como nas
 * sondagens: participação separada da resposta, uma vez por pessoa, fecho automático e
 * resultados só depois de fechar (por defeito). Âmbito territorial opcional: fora do
 * nacional, só participam os filiados desse território (filiação aprovada). Como nas
 * sondagens, cada uma é da plataforma ou de uma organização (3B.7).
 */

export const CONSULTATION_QUESTION_KINDS = [
  'single_choice',
  'multiple_choice',
  'scale',
  'text',
] as const;
export const consultationQuestionKindSchema = z.enum(CONSULTATION_QUESTION_KINDS);
export type ConsultationQuestionKind = z.infer<typeof consultationQuestionKindSchema>;

export const CONSULTATION_SCOPES = ['national', 'island', 'municipality', 'diaspora'] as const;
export const consultationScopeSchema = z.enum(CONSULTATION_SCOPES);
export type ConsultationScope = z.infer<typeof consultationScopeSchema>;

export const CONSULTATION_TITLE_MAX = 200;
export const CONSULTATION_DESCRIPTION_MAX = 4000;
export const CONSULTATION_PROMPT_MAX = 300;
export const CONSULTATION_OPTION_MAX = 120;
export const CONSULTATION_SCALE_LABEL_MAX = 60;
export const CONSULTATION_TEXT_MAX = 1000;
export const CONSULTATION_QUESTIONS_MAX = 20;
export const CONSULTATION_OPTIONS_MIN = 2;
export const CONSULTATION_OPTIONS_MAX = 10;
/** Escala fixa de 1 a 5 (textos dos extremos opcionais). */
export const CONSULTATION_SCALE = [1, 2, 3, 4, 5] as const;

// ───────────────────────── Público ─────────────────────────

export const consultationQuestionSchema = z.object({
  id: idSchema,
  kind: consultationQuestionKindSchema,
  prompt: z.string(),
  required: z.boolean(),
  maxChoices: z.number().int().min(1),
  scaleMinLabel: z.string().nullable(),
  scaleMaxLabel: z.string().nullable(),
  options: z.array(z.object({ id: idSchema, label: z.string() })),
});
export type ConsultationQuestion = z.infer<typeof consultationQuestionSchema>;

/**
 * Resultados por pergunta: contagem por opção (escolha), por valor (escala, com a média) ou
 * só o número de comentários (os textos não são públicos: vão para o relatório).
 */
export const consultationQuestionResultSchema = z.object({
  questionId: idSchema,
  /** Quantas pessoas responderam a esta pergunta (as opcionais podem ficar sem resposta). */
  answered: z.number().int().min(0),
  options: z.array(z.object({ optionId: idSchema, count: z.number().int().min(0) })),
  scale: z.array(z.object({ value: z.number().int(), count: z.number().int().min(0) })),
  average: z.number().nullable(),
});
export type ConsultationQuestionResult = z.infer<typeof consultationQuestionResultSchema>;

/** Situação de quem pede (só com sessão). */
export const consultationMeSchema = z.object({
  participated: z.boolean(),
  eligible: z.boolean(),
  /** Porque não pode participar: fora do público (filiados, ou filiados e simpatizantes), ou filiado de outro território. */
  reason: z.enum(['members_only', 'out_of_scope']).nullable(),
});
export type ConsultationMe = z.infer<typeof consultationMeSchema>;

const territorySchema = z.object({ slug: z.string(), name: z.string() }).nullable();

export const consultationSchema = z.object({
  id: idSchema,
  title: z.string(),
  description: z.string().nullable(),
  /** A proposta em consulta, se for pública. */
  proposal: z.object({ slug: z.string(), title: z.string() }).nullable(),
  organization: pollOwnerSchema,
  audience: pollAudienceSchema,
  visibility: pollVisibilitySchema,
  scope: consultationScopeSchema,
  /** Ilha (âmbito `island`) ou concelho (`municipality`). */
  territory: territorySchema,
  resultsVisibility: pollResultsVisibilitySchema,
  questions: z.array(consultationQuestionSchema),
  phase: pollPhaseSchema,
  publishedAt: z.iso.datetime({ offset: true }),
  closesAt: z.iso.datetime({ offset: true }),
  participants: z.number().int().min(0),
  /** null: ainda não visíveis para quem pede. */
  results: z.array(consultationQuestionResultSchema).nullable(),
  me: consultationMeSchema.nullable(),
});
export type Consultation = z.infer<typeof consultationSchema>;

export const consultationPageSchema = pageSchema(consultationSchema);
export const consultationListQuerySchema = paginationQuerySchema.extend({
  phase: pollPhaseSchema.default('open'),
  /** Só as desta proposta (as da organização dona dela). */
  proposalId: idSchema.optional(),
  /** As de uma organização; sem ela (nem proposta), as da plataforma. */
  organization: slugSchema.optional(),
});
export type ConsultationListQuery = z.infer<typeof consultationListQuerySchema>;

/** Uma resposta por pergunta: opções (escolha), valor (escala) ou texto (comentário). */
export const consultationAnswerItemSchema = z
  .object({
    questionId: idSchema,
    optionIds: z.array(idSchema).min(1).max(CONSULTATION_OPTIONS_MAX).optional(),
    value: z.number().int().min(1).max(CONSULTATION_SCALE.length).optional(),
    text: z.string().trim().min(1).max(CONSULTATION_TEXT_MAX).optional(),
  })
  .refine((a) => [a.optionIds, a.value, a.text].filter((v) => v !== undefined).length === 1, {
    message: 'Uma resposta por pergunta: opções, valor ou texto.',
  })
  .refine((a) => !a.optionIds || new Set(a.optionIds).size === a.optionIds.length, {
    message: 'Opções repetidas.',
  });

export const consultationAnswerSchema = z.object({
  answers: z
    .array(consultationAnswerItemSchema)
    .max(CONSULTATION_QUESTIONS_MAX)
    .refine((list) => new Set(list.map((a) => a.questionId)).size === list.length, {
      message: 'Pergunta repetida.',
    }),
});
export type ConsultationAnswer = z.infer<typeof consultationAnswerSchema>;

// ───────────────────────── Gestão (consultation:manage) ─────────────────────────

const optionLabelsSchema = z
  .array(z.string().trim().min(1).max(CONSULTATION_OPTION_MAX))
  .max(CONSULTATION_OPTIONS_MAX);

export const consultationQuestionInputSchema = z
  .object({
    kind: consultationQuestionKindSchema,
    prompt: z.string().trim().min(1).max(CONSULTATION_PROMPT_MAX),
    required: z.boolean().default(true),
    maxChoices: z.number().int().min(1).max(CONSULTATION_OPTIONS_MAX).default(1),
    scaleMinLabel: z.string().trim().max(CONSULTATION_SCALE_LABEL_MAX).optional(),
    scaleMaxLabel: z.string().trim().max(CONSULTATION_SCALE_LABEL_MAX).optional(),
    /** Só nas perguntas de escolha (2 a 10, sem repetidas). */
    options: optionLabelsSchema.default([]),
  })
  .superRefine((q, ctx) => {
    const choice = q.kind === 'single_choice' || q.kind === 'multiple_choice';
    if (choice && (q.options.length < CONSULTATION_OPTIONS_MIN || q.options.length > 10)) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'De 2 a 10 opções.' });
    }
    if (!choice && q.options.length > 0) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Só nas perguntas de escolha.' });
    }
    const lower = q.options.map((o) => o.toLocaleLowerCase('pt'));
    if (new Set(lower).size !== lower.length) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Opções repetidas.' });
    }
    if (q.kind === 'multiple_choice' ? q.maxChoices > q.options.length : q.maxChoices !== 1) {
      ctx.addIssue({ code: 'custom', path: ['maxChoices'], message: 'Escolhas a mais.' });
    }
  });
export type ConsultationQuestionInput = z.input<typeof consultationQuestionInputSchema>;

const questionsSchema = z
  .array(consultationQuestionInputSchema)
  .min(1)
  .max(CONSULTATION_QUESTIONS_MAX);

/** Âmbito coerente: território só onde faz sentido; fora do nacional, só filiados. */
function scopeIssues(
  v: {
    audience?: PollAudience | undefined;
    scope?: ConsultationScope | undefined;
    scopeRegion?: string | null | undefined;
    scopeMunicipality?: string | null | undefined;
  },
  ctx: z.RefinementCtx,
) {
  if (v.scope === undefined) return;
  if (v.scope !== 'national' && v.audience !== 'members') {
    ctx.addIssue({ code: 'custom', path: ['audience'], message: 'Só membros fora do nacional.' });
  }
  if (v.scope === 'island' && !v.scopeRegion) {
    ctx.addIssue({ code: 'custom', path: ['scopeRegion'], message: 'Indique a ilha.' });
  }
  if (v.scope === 'municipality' && !v.scopeMunicipality) {
    ctx.addIssue({ code: 'custom', path: ['scopeMunicipality'], message: 'Indique o concelho.' });
  }
}

const consultationFields = {
  title: z.string().trim().min(1).max(CONSULTATION_TITLE_MAX),
  description: z.string().trim().max(CONSULTATION_DESCRIPTION_MAX).optional(),
  proposalId: idSchema.nullable().optional(),
  audience: pollAudienceSchema.default('everyone'),
  visibility: pollVisibilitySchema.default('public'),
  scope: consultationScopeSchema.default('national'),
  /** Ilha (slug), no âmbito `island`. */
  scopeRegion: slugSchema.nullable().optional(),
  /** Concelho (slug), no âmbito `municipality`. */
  scopeMunicipality: slugSchema.nullable().optional(),
  resultsVisibility: pollResultsVisibilitySchema.default('after_close'),
  closesAt: z.iso.datetime({ offset: true }).nullable().optional(),
  questions: questionsSchema,
};

export const consultationCreateSchema = z.object(consultationFields).superRefine(scopeIssues);
export type ConsultationCreate = z.input<typeof consultationCreateSchema>;

/**
 * Só rascunhos se editam. `questions` substitui o questionário inteiro. Âmbito, público e
 * território mudam juntos (enviar os três quando um muda).
 */
export const consultationUpdateSchema = z
  .object({
    title: consultationFields.title,
    description: z.string().trim().max(CONSULTATION_DESCRIPTION_MAX),
    proposalId: idSchema.nullable(),
    audience: pollAudienceSchema,
    visibility: pollVisibilitySchema,
    scope: consultationScopeSchema,
    scopeRegion: slugSchema.nullable(),
    scopeMunicipality: slugSchema.nullable(),
    resultsVisibility: pollResultsVisibilitySchema,
    closesAt: z.iso.datetime({ offset: true }).nullable(),
    questions: questionsSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' })
  .superRefine(scopeIssues);
export type ConsultationUpdate = z.infer<typeof consultationUpdateSchema>;

export const adminConsultationSchema = consultationSchema
  .omit({
    phase: true,
    publishedAt: true,
    closesAt: true,
    me: true,
    proposal: true,
    organization: true,
  })
  .extend({
    status: pollStatusSchema,
    phase: z.enum(ADMIN_POLL_PHASES),
    proposal: z.object({ id: idSchema, slug: z.string(), title: z.string() }).nullable(),
    closesAt: z.iso.datetime({ offset: true }).nullable(),
    publishedAt: z.iso.datetime({ offset: true }).nullable(),
    createdAt: z.iso.datetime({ offset: true }),
    updatedAt: z.iso.datetime({ offset: true }),
  });
export type AdminConsultation = z.infer<typeof adminConsultationSchema>;

export const adminConsultationPageSchema = pageSchema(adminConsultationSchema);
export const adminConsultationListQuerySchema = paginationQuerySchema.extend({
  phase: z.enum(ADMIN_POLL_PHASES).optional(),
});
export type AdminConsultationListQuery = z.infer<typeof adminConsultationListQuerySchema>;

/**
 * Relatório (depois de fechar): resultados agregados e os comentários, anónimos e sem
 * ordem temporal (não se sabe quem escreveu nem quando).
 */
export const consultationReportSchema = z.object({
  consultation: adminConsultationSchema,
  comments: z.array(z.object({ questionId: idSchema, texts: z.array(z.string()) })),
});
export type ConsultationReport = z.infer<typeof consultationReportSchema>;
