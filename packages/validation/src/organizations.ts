import { z } from 'zod';
import { slugSchema } from './common';
import { membershipStatusSchema } from './membership';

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
