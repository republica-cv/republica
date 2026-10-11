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
];
