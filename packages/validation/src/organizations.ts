import { z } from 'zod';
import { idSchema, paginationQuerySchema, slugSchema } from './common';
import { municipalityRefSchema, pageSchema } from './content';
import { diasporaCountrySchema, membershipStatusSchema } from './membership';
import { ORGANIZATION_TERRITORY_ROLES, organizationTeamRoleSchema } from './roles';

/**
 * Organizações (ADR-019): partidos e associações com bases na REPÚBLICA (a plataforma). A
 * organização n.º 1 é o Movimento Libertário: id fixo, igual em todos os ambientes, criada
 * pela migração; o conteúdo e as adesões de antes da 3B são dela.
 */
export const FIRST_ORGANIZATION_ID = '00000000-0000-4000-9000-000000000001';

export const ORGANIZATION_KINDS = ['party', 'association'] as const;
export const organizationKindSchema = z.enum(ORGANIZATION_KINDS);
export type OrganizationKind = z.infer<typeof organizationKindSchema>;

export const ORGANIZATION_STATUSES = [
  'requested',
  'verified',
  'rejected',
  'suspended',
  'archived',
] as const;
export const organizationStatusSchema = z.enum(ORGANIZATION_STATUSES);
export type OrganizationStatus = z.infer<typeof organizationStatusSchema>;

/** Filiado (num partido, só um: art. 14.º da Lei n.º 102/V/99) ou simpatizante. */
export const ORGANIZATION_MEMBER_KINDS = ['member', 'supporter'] as const;
export const organizationMemberKindSchema = z.enum(ORGANIZATION_MEMBER_KINDS);
export type OrganizationMemberKind = z.infer<typeof organizationMemberKindSchema>;

/** Cor de destaque escolhida pela organização (#RRGGBB, maiúsculas como na BD). */
export const accentColorSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^#[0-9A-F]{6}$/);

/** O que é público de uma organização verificada (nunca pessoas nem o comprovativo). */
export const organizationSchema = z.object({
  slug: z.string(),
  kind: organizationKindSchema,
  name: z.string(),
  acronym: z.string().nullable(),
  description: z.string().nullable(),
  accentColor: z.string().nullable(),
  website: z.string().nullable(),
  contactEmail: z.string().nullable(),
  isDemo: z.boolean(),
  /**
   * O símbolo (3B.5d): a versão da imagem, para a ligação em cache
   * (`organizationSymbolUrl` no cliente da API); null sem símbolo.
   */
  symbolVersion: z.string().nullable(),
});
export type Organization = z.infer<typeof organizationSchema>;

export const organizationListSchema = z.object({ data: z.array(organizationSchema) });

/** A versão do símbolo pedida (`?v=`): com a certa, a imagem fica em cache para sempre. */
export const symbolQuerySchema = z.object({ v: z.string().max(64).optional() });

/**
 * Secções públicas que uma organização pode ter na plataforma (3B.5b). As de todas as
 * verificadas estão em `SHARED_ORGANIZATION_SECTIONS`; o resto (a transparência), por agora, só
 * a organização n.º 1 o tem.
 */
export const ORGANIZATION_SECTIONS = [
  'proposals',
  'news',
  'documents',
  'agenda',
  'transparency',
  'polls',
  'consultations',
  'membership',
] as const;

/**
 * As secções de todas as organizações verificadas: o conteúdo (3B.8c), a agenda (3B.8), as
 * sondagens e as consultas (3B.7) e a adesão (3B.6). A transparência, por agora, só na n.º 1
 * (as contas por organização chegam na 3B.9).
 */
export const SHARED_ORGANIZATION_SECTIONS = [
  'proposals',
  'news',
  'documents',
  'agenda',
  'polls',
  'consultations',
  'membership',
] as const;
export type OrganizationSection = (typeof ORGANIZATION_SECTIONS)[number];

/** A página pública de uma organização: o público e as secções que já tem. */
export const organizationDetailSchema = organizationSchema.extend({
  sections: z.array(z.enum(ORGANIZATION_SECTIONS)),
});
export type OrganizationDetail = z.infer<typeof organizationDetailSchema>;
export type OrganizationList = z.infer<typeof organizationListSchema>;

export const organizationListQuerySchema = z.object({
  kind: organizationKindSchema.optional(),
});
export type OrganizationListQuery = z.infer<typeof organizationListQuerySchema>;

export const organizationParamsSchema = z.object({ slug: slugSchema });
/** Um recurso de uma organização no painel dela (sondagem, consulta…). */
export const organizationItemParamsSchema = z.object({ slug: slugSchema, id: idSchema });

/** As minhas ligações a organizações (só a própria pessoa as vê). */
export const myOrganizationSchema = z.object({
  organization: organizationSchema,
  kind: organizationMemberKindSchema,
  status: membershipStatusSchema,
});
export const myOrganizationsSchema = z.object({ data: z.array(myOrganizationSchema) });
export type MyOrganizations = z.infer<typeof myOrganizationsSchema>;

// ───────────────────────── Painel das organizações (3B.3) ─────────────────────────

/** Uma organização vista pela sua equipa: estado, plano, os meus papéis e permissões. */
export const consoleOrganizationSchema = organizationSchema.extend({
  status: organizationStatusSchema,
  plan: z.enum(['free']),
  verifiedAt: z.string().nullable(),
  /** Motivo da última decisão da equipa da plataforma (recusa, suspensão, arquivo). */
  statusReason: z.string().nullable(),
  /** Os meus papéis nesta organização. */
  roles: z.array(z.string()),
  /** As minhas permissões efetivas nesta organização (para o painel mostrar o que posso fazer). */
  permissions: z.array(z.string()),
});
export type ConsoleOrganization = z.infer<typeof consoleOrganizationSchema>;
export const consoleOrganizationListSchema = z.object({
  data: z.array(consoleOrganizationSchema),
});

const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(max).nullable(),
  );

/**
 * O que a equipa muda no perfil. O nome e o tipo identificam a organização verificada e só a
 * equipa da plataforma os muda (3B.4).
 */
export const organizationProfileUpdateSchema = z.object({
  acronym: optionalText(20).optional(),
  description: optionalText(2000).optional(),
  accentColor: z.preprocess((v) => (v === '' ? null : v), accentColorSchema.nullable()).optional(),
  contactEmail: z
    .preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
      z.email().max(200).nullable(),
    )
    .optional(),
  website: z
    .preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
      z
        .url({ protocol: /^https?$/ })
        .max(300)
        .nullable(),
    )
    .optional(),
});
export type OrganizationProfileUpdate = z.infer<typeof organizationProfileUpdateSchema>;

/** Uma ilha ou um concelho (só o slug e o nome). */
const territoryRefSchema = z.object({ slug: z.string(), name: z.string() });

export const teamMemberSchema = z.object({
  grantId: z.uuid(),
  userId: z.uuid(),
  displayName: z.string().nullable(),
  role: z.string(),
  /** O território da coordenação (3B.8c-4); os outros papéis não têm. */
  region: territoryRefSchema.nullable(),
  municipality: territoryRefSchema.nullable(),
  grantedAt: z.string(),
});
export type TeamMember = z.infer<typeof teamMemberSchema>;
export const teamListSchema = z.object({ data: z.array(teamMemberSchema) });

export const teamAddSchema = z
  .object({
    /** A pessoa já tem de ter conta na plataforma (e ter entrado pelo menos uma vez). */
    email: z.email().max(200),
    role: organizationTeamRoleSchema,
    /** A ilha (coordenação de ilha) ou o concelho (coordenação de concelho), pelo slug. */
    region: slugSchema.optional(),
    municipality: slugSchema.optional(),
  })
  .superRefine((v, ctx) => {
    // Cada coordenação leva o seu território (e só esse); os outros papéis, nenhum.
    const needs = (ORGANIZATION_TERRITORY_ROLES as Partial<Record<string, string>>)[v.role];
    for (const field of ['region', 'municipality'] as const) {
      if (needs === field && !v[field]) {
        ctx.addIssue({ code: 'custom', path: [field], message: 'required' });
      } else if (needs !== field && v[field]) {
        ctx.addIssue({ code: 'custom', path: [field], message: 'not_allowed' });
      }
    }
  });
export type TeamAdd = z.infer<typeof teamAddSchema>;
export const teamGrantParamsSchema = z.object({ slug: slugSchema, grantId: z.uuid() });

// ───────────────────────── Pedido e verificação (3B.4) ─────────────────────────

/**
 * Endereços que não podem ser o slug de uma organização: são páginas do painel das
 * organizações (`gestao.republica.cv/<slug>`) ou podem vir a ser.
 */
export const RESERVED_ORGANIZATION_SLUGS = [
  // O nome da plataforma: nenhuma organização o usa.
  'republica',
  'entrar',
  'seguranca',
  'registar',
  'sem-acesso',
  'conta',
  'api',
  'admin',
  'ajuda',
] as const;

const optionalUrl = z
  .preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z
      .url({ protocol: /^https?$/ })
      .max(300)
      .nullable(),
  )
  .optional();

/**
 * «Registar a minha organização»: os dados públicos, o contacto genérico (por onde a equipa
 * da plataforma fala com a organização), a referência do registo e o comprovativo (PDF já
 * enviado diretamente para o armazenamento privado). Quem pede fica na direção.
 */
export const organizationRequestSchema = z.object({
  kind: organizationKindSchema,
  name: z.string().trim().min(3).max(120),
  acronym: optionalText(20).optional(),
  description: optionalText(2000).optional(),
  /** Um endereço da organização, nunca o de uma pessoa (a página pública mostra-o). */
  contactEmail: z.email().max(200),
  website: optionalUrl,
  /** Partidos: a decisão do Tribunal Constitucional publicada no B.O.; associações: o registo. */
  registrationRef: z.string().trim().min(3).max(300),
  /** O envio direto do comprovativo (`POST /me/organization-requests/proof`). */
  proofUploadId: z.uuid(),
  /** Declaro que represento a organização e que os dados são verdadeiros. */
  declaration: z.literal(true),
});
export type OrganizationRequest = z.infer<typeof organizationRequestSchema>;

export const organizationRequestResultSchema = z.object({
  slug: z.string(),
  status: organizationStatusSchema,
});

/** O que a equipa da plataforma vê: o público, o registo e o estado. Nunca pessoas. */
export const adminOrganizationSchema = organizationSchema.extend({
  status: organizationStatusSchema,
  plan: z.enum(['free']),
  registrationRef: z.string().nullable(),
  hasProof: z.boolean(),
  statusReason: z.string().nullable(),
  requestedAt: z.string(),
  verifiedAt: z.string().nullable(),
  statusChangedAt: z.string().nullable(),
  /** A organização n.º 1: não muda de estado enquanto as rotas atuais dependerem dela. */
  protected: z.boolean(),
});
export type AdminOrganization = z.infer<typeof adminOrganizationSchema>;
export const adminOrganizationListSchema = z.object({ data: z.array(adminOrganizationSchema) });

export const adminOrganizationListQuerySchema = z.object({
  status: organizationStatusSchema.optional(),
  kind: organizationKindSchema.optional(),
});
export type AdminOrganizationListQuery = z.infer<typeof adminOrganizationListQuerySchema>;

/**
 * Decisões da equipa da plataforma. Recusar, suspender e arquivar pedem o motivo, que a
 * organização vê.
 */
export const ORGANIZATION_DECISIONS = [
  'verify',
  'reject',
  'suspend',
  'reactivate',
  'archive',
] as const;
export type OrganizationDecisionAction = (typeof ORGANIZATION_DECISIONS)[number];
export const DECISIONS_NEEDING_REASON: readonly OrganizationDecisionAction[] = [
  'reject',
  'suspend',
  'archive',
];

export const organizationDecisionSchema = z
  .object({
    action: z.enum(ORGANIZATION_DECISIONS),
    reason: optionalText(500).optional(),
  })
  .superRefine((v, ctx) => {
    if (DECISIONS_NEEDING_REASON.includes(v.action) && !v.reason) {
      ctx.addIssue({ code: 'custom', path: ['reason'], message: 'required' });
    }
  });
export type OrganizationDecision = z.infer<typeof organizationDecisionSchema>;

// ───────────────────────── Filiados e simpatizantes (3B.6) ─────────────────────────

/**
 * Versão do texto do consentimento de simpatizante (fica em `consents`, com a organização).
 * Provisória: os textos para as organizações são DEMO até haver jurista (ADR-019).
 */
export const SUPPORTER_TEXT_VERSION = '2026-12-provisorio';

const territorySchema = z.object({
  municipality: municipalityRefSchema.nullable(),
  diasporaCountry: z.string().nullable(),
});

/** A minha ligação a uma organização (só a própria pessoa a vê). */
export const organizationLinkSchema = z.object({
  kind: organizationMemberKindSchema,
  status: membershipStatusSchema,
  territory: territorySchema,
  requestedAt: z.iso.datetime({ offset: true }),
  decidedAt: z.iso.datetime({ offset: true }).nullable(),
  /** Motivo de uma recusa (só quando há). */
  decisionNote: z.string().nullable(),
});
export type OrganizationLink = z.infer<typeof organizationLinkSchema>;
export const myOrganizationLinkSchema = z.object({ link: organizationLinkSchema.nullable() });

/** Seguir (simpatizante): imediato, com o consentimento para esta organização. */
export const followSchema = z.object({ consentData: z.literal(true) });

/**
 * Pedir a filiação: concelho OU país da diáspora, os princípios e o consentimento. Nos
 * partidos, também a declaração de cidadania cabo-verdiana e de idade (art. 13.º).
 */
export const filiationRequestSchema = z
  .object({
    municipality: slugSchema.optional(),
    diasporaCountry: diasporaCountrySchema.optional(),
    acceptPrinciples: z.literal(true),
    consentData: z.literal(true),
    /** Declaro que sou cidadão cabo-verdiano com 18 anos ou mais (obrigatório nos partidos). */
    partyDeclaration: z.literal(true).optional(),
  })
  .refine((v) => Boolean(v.municipality) !== Boolean(v.diasporaCountry), {
    path: ['municipality'],
    message: 'territory',
  });
export type FiliationRequest = z.infer<typeof filiationRequestSchema>;

/** Filiados e simpatizantes, para a direção da organização (member:manage). */
export const consoleMemberSchema = z.object({
  userId: z.uuid(),
  displayName: z.string().nullable(),
  kind: organizationMemberKindSchema,
  status: membershipStatusSchema,
  territory: territorySchema,
  requestedAt: z.iso.datetime({ offset: true }),
  decidedAt: z.iso.datetime({ offset: true }).nullable(),
  decisionNote: z.string().nullable(),
  /** Partidos: quando declarou a cidadania e a idade (art. 13.º). */
  partyDeclarationAt: z.iso.datetime({ offset: true }).nullable(),
  isDemo: z.boolean(),
});
export type ConsoleMember = z.infer<typeof consoleMemberSchema>;
export const consoleMemberPageSchema = pageSchema(consoleMemberSchema);
export const consoleMemberListQuerySchema = paginationQuerySchema.extend({
  status: membershipStatusSchema.default('pending'),
  kind: organizationMemberKindSchema.default('member'),
});
export interface ConsoleMemberListQuery {
  status?: z.infer<typeof membershipStatusSchema>;
  kind?: OrganizationMemberKind;
  limit?: number;
  cursor?: string;
}
export const consoleMemberParamsSchema = z.object({ slug: slugSchema, userId: z.uuid() });
