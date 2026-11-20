import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { municipalityRefSchema, pageSchema } from './content';

/**
 * Membros (entrega 2.2). Ser membro de um movimento político revela uma opinião política
 * (dado sensível): só a própria pessoa e quem aprova veem o pedido, com consentimento
 * explícito (`consents.type = membership`). Aprovar dá o papel MEMBER.
 */

export const MEMBERSHIP_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export const membershipStatusSchema = z.enum(MEMBERSHIP_STATUSES);
export type MembershipStatus = z.infer<typeof membershipStatusSchema>;

/**
 * Versão do texto de princípios e do consentimento aceites no pedido (fica em `consents`).
 * Provisória: os princípios ainda estão por definir pela direção.
 */
export const MEMBERSHIP_TEXT_VERSION = '2026-11-provisorio';

/** Passos do acolhimento de um membro novo (retomável noutro dispositivo). */
export const ONBOARDING_STEPS = ['welcome', 'profile', 'principles', 'explore'] as const;
export const onboardingStepSchema = z.enum(ONBOARDING_STEPS);
export type OnboardingStep = z.infer<typeof onboardingStepSchema>;

/** País da diáspora (ISO 3166-1 alfa-2). Cabo Verde escolhe-se pelo concelho. */
export const diasporaCountrySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/)
  .refine((c) => c !== 'CV', { message: 'use_municipality' });

/** Pedido: concelho OU país da diáspora, princípios e consentimento explícito. */
export const membershipRequestSchema = z
  .object({
    municipality: slugSchema.optional(),
    diasporaCountry: diasporaCountrySchema.optional(),
    /** Li e aceito os princípios (texto com versão MEMBERSHIP_TEXT_VERSION). */
    acceptPrinciples: z.literal(true),
    /** Consentimento explícito para tratar o dado sensível "é membro". */
    consentData: z.literal(true),
  })
  .refine((v) => Boolean(v.municipality) !== Boolean(v.diasporaCountry), {
    path: ['municipality'],
    message: 'territory',
  });
export type MembershipRequest = z.infer<typeof membershipRequestSchema>;

const territoryOfMemberSchema = z.object({
  municipality: municipalityRefSchema.nullable(),
  diasporaCountry: z.string().nullable(),
});

/** O meu pedido / estado de membro. */
export const membershipSchema = z.object({
  status: membershipStatusSchema,
  territory: territoryOfMemberSchema,
  requestedAt: z.iso.datetime({ offset: true }),
  decidedAt: z.iso.datetime({ offset: true }).nullable(),
  /** Motivo de uma recusa (só quando há). */
  decisionNote: z.string().nullable(),
  /** Passos do acolhimento já feitos (só depois de aprovado). */
  onboarding: z.array(onboardingStepSchema),
});
export type Membership = z.infer<typeof membershipSchema>;

export const myMembershipSchema = z.object({ membership: membershipSchema.nullable() });

export const onboardingStepBodySchema = z.object({ step: onboardingStepSchema });

// ───────────────────────── Gestão (member:manage) ─────────────────────────

export const adminMembershipSchema = z.object({
  userId: idSchema,
  displayName: z.string().nullable(),
  status: membershipStatusSchema,
  territory: territoryOfMemberSchema,
  requestedAt: z.iso.datetime({ offset: true }),
  decidedAt: z.iso.datetime({ offset: true }).nullable(),
  decisionNote: z.string().nullable(),
  isDemo: z.boolean(),
});
export type AdminMembership = z.infer<typeof adminMembershipSchema>;
export const adminMembershipPageSchema = pageSchema(adminMembershipSchema);

export const adminMembershipListQuerySchema = paginationQuerySchema.extend({
  status: membershipStatusSchema.default('pending'),
});

export const membershipDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  /** Motivo (opcional), mostrado a quem pediu quando é uma recusa. */
  note: z.string().trim().max(500).optional(),
});
export type MembershipDecision = z.infer<typeof membershipDecisionSchema>;

export const memberParamsSchema = z.object({ userId: idSchema });
