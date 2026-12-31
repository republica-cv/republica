import { z } from 'zod';

/**
 * Papéis RBAC (especificação §26 + docs/voting.md).
 * A autorização é sempre verificada no `apps/api`; os clientes usam isto só para mostrar/esconder UI.
 */
export const ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'EDITOR',
  'MODERATOR',
  'ANALYST',
  'FINANCE',
  'REGIONAL_ADMIN',
  'LOCAL_COORDINATOR',
  'VOLUNTEER',
  'MEMBER',
  'USER',
  'ELECTION_COMMISSION',
  'ELECTION_TRUSTEE',
  'IDENTITY_REVIEWER',
  // Organizações (ADR-019): gere o perfil, a equipa e as adesões de uma organização.
  'ORG_ADMIN',
] as const;

export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

/** Papéis que exigem MFA ativo (docs/security.md). */
export const ROLES_REQUIRING_MFA: readonly Role[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'EDITOR',
  'MODERATOR',
  'ANALYST',
  'FINANCE',
  'REGIONAL_ADMIN',
  // Desde a 3B.8c-4 (decisão do fundador): todos os papéis da equipa de uma organização.
  'LOCAL_COORDINATOR',
  'ELECTION_COMMISSION',
  'ELECTION_TRUSTEE',
  'IDENTITY_REVIEWER',
  'ORG_ADMIN',
];

/**
 * Papéis que a direção de uma organização atribui na sua equipa (ADR-019, 3B.3). A coordenação
 * de uma ilha ou de um concelho (3B.8c-4) leva o território e só trata das propostas dele.
 */
export const ORGANIZATION_TEAM_ROLES = [
  'ORG_ADMIN',
  'EDITOR',
  'FINANCE',
  'REGIONAL_ADMIN',
  'LOCAL_COORDINATOR',
] as const satisfies readonly Role[];

/** O território de cada papel de coordenação na equipa: uma ilha ou um concelho. */
export const ORGANIZATION_TERRITORY_ROLES = {
  REGIONAL_ADMIN: 'region',
  LOCAL_COORDINATOR: 'municipality',
} as const satisfies Partial<
  Record<(typeof ORGANIZATION_TEAM_ROLES)[number], 'region' | 'municipality'>
>;
export const organizationTeamRoleSchema = z.enum(ORGANIZATION_TEAM_ROLES);
export type OrganizationTeamRole = z.infer<typeof organizationTeamRoleSchema>;
