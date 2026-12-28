import { z } from 'zod';
import { slugSchema } from './common';
import { membershipStatusSchema } from './membership';
import { organizationTeamRoleSchema } from './roles';

/**
 * Organizações (ADR-019): partidos e associações com bases na plataforma. A REPÚBLICA é a
 * organização n.º 1 (id fixo, igual em todos os ambientes: criada pela migração).
 */
export const REPUBLICA_ORGANIZATION_ID = '00000000-0000-4000-9000-000000000001';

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
});
export type Organization = z.infer<typeof organizationSchema>;

export const organizationListSchema = z.object({ data: z.array(organizationSchema) });
export type OrganizationList = z.infer<typeof organizationListSchema>;

export const organizationListQuerySchema = z.object({
  kind: organizationKindSchema.optional(),
});
export type OrganizationListQuery = z.infer<typeof organizationListQuerySchema>;

export const organizationParamsSchema = z.object({ slug: slugSchema });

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

export const teamMemberSchema = z.object({
  grantId: z.uuid(),
  userId: z.uuid(),
  displayName: z.string().nullable(),
  role: z.string(),
  grantedAt: z.string(),
});
export type TeamMember = z.infer<typeof teamMemberSchema>;
export const teamListSchema = z.object({ data: z.array(teamMemberSchema) });

export const teamAddSchema = z.object({
  /** A pessoa já tem de ter conta na plataforma (e ter entrado pelo menos uma vez). */
  email: z.email().max(200),
  role: organizationTeamRoleSchema,
});
export type TeamAdd = z.infer<typeof teamAddSchema>;
export const teamGrantParamsSchema = z.object({ slug: slugSchema, grantId: z.uuid() });
