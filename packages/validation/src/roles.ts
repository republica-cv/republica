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
  'ELECTION_COMMISSION',
  'ELECTION_TRUSTEE',
  'IDENTITY_REVIEWER',
  'ORG_ADMIN',
];

/**
 * Papéis que a direção de uma organização atribui na sua equipa (ADR-019, 3B.3). Os de
 * território (coordenação) entram com as adesões das organizações (3B.6).
 */
export const ORGANIZATION_TEAM_ROLES = [
  'ORG_ADMIN',
  'EDITOR',
  'FINANCE',
] as const satisfies readonly Role[];
export const organizationTeamRoleSchema = z.enum(ORGANIZATION_TEAM_ROLES);
export type OrganizationTeamRole = z.infer<typeof organizationTeamRoleSchema>;
