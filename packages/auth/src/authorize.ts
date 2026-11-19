import { ROLES_REQUIRING_MFA, type Role } from '@republica/validation';
import { ROLE_PERMISSIONS, SCOPED_ROLES, type Permission } from './permissions';

/** Nível de garantia da sessão: aal2 = segundo fator (MFA) verificado nesta sessão. */
export type AssuranceLevel = 'aal1' | 'aal2';

export interface RoleGrant {
  role: Role;
  /** Âmbito territorial (só para papéis em SCOPED_ROLES). */
  scopeRegionId?: string | null;
  scopeMunicipalityId?: string | null;
}

/** Quem faz o pedido, já autenticado e com os papéis lidos da BD (nunca do token). */
export interface Principal {
  userId: string;
  sessionId: string;
  aal: AssuranceLevel;
  roles: readonly RoleGrant[];
}

/** Território do recurso, para papéis com âmbito. */
export interface ResourceScope {
  regionId?: string | null;
  municipalityId?: string | null;
}

export type AuthorizationResult =
  | { allowed: true }
  | { allowed: false; reason: 'FORBIDDEN' }
  /** A permissão existiria com MFA: o cliente deve pedir o segundo fator. */
  | { allowed: false; reason: 'MFA_REQUIRED' };

const requiresMfa = (role: Role) => ROLES_REQUIRING_MFA.includes(role);

function grantCoversScope(grant: RoleGrant, scope: ResourceScope | undefined): boolean {
  if (!SCOPED_ROLES.includes(grant.role)) return true;
  // Papel com âmbito sem âmbito definido não concede nada (falha fechada).
  if (!grant.scopeRegionId && !grant.scopeMunicipalityId) return false;
  // Sem âmbito no recurso (ex.: listar), o papel aplica-se; o filtro territorial é da rota.
  if (!scope) return true;
  if (grant.scopeMunicipalityId) return grant.scopeMunicipalityId === scope.municipalityId;
  return grant.scopeRegionId === scope.regionId;
}

/**
 * Decide se o principal pode exercer `permission` (opcionalmente sobre um recurso com âmbito).
 * Regras:
 * 1. A permissão tem de vir de pelo menos um papel do utilizador.
 * 2. Papéis administrativos (ROLES_REQUIRING_MFA) só contam numa sessão aal2.
 * 3. Papéis com âmbito (ilha/concelho) só contam dentro desse âmbito.
 */
export function authorize(
  principal: Principal,
  permission: Permission,
  scope?: ResourceScope,
): AuthorizationResult {
  let wouldBeAllowedWithMfa = false;

  for (const grant of principal.roles) {
    if (!ROLE_PERMISSIONS[grant.role].includes(permission)) continue;
    if (!grantCoversScope(grant, scope)) continue;
    if (requiresMfa(grant.role) && principal.aal !== 'aal2') {
      wouldBeAllowedWithMfa = true;
      continue;
    }
    return { allowed: true };
  }

  return { allowed: false, reason: wouldBeAllowedWithMfa ? 'MFA_REQUIRED' : 'FORBIDDEN' };
}

/**
 * Papéis que contam nesta sessão: os administrativos só com MFA, e os de âmbito só com
 * âmbito definido (falha fechada). Usado nas permissões efetivas e nas feature flags.
 */
export function activeRoles(principal: Principal): Role[] {
  const result = new Set<Role>();
  for (const grant of principal.roles) {
    if (requiresMfa(grant.role) && principal.aal !== 'aal2') continue;
    if (SCOPED_ROLES.includes(grant.role) && !grant.scopeRegionId && !grant.scopeMunicipalityId) {
      continue;
    }
    result.add(grant.role);
  }
  return [...result];
}

/** Permissões efetivas nesta sessão (para o cliente adaptar a UI). Ignora âmbitos. */
export function effectivePermissions(principal: Principal): Permission[] {
  const result = new Set<Permission>();
  for (const role of activeRoles(principal)) {
    for (const p of ROLE_PERMISSIONS[role]) result.add(p);
  }
  return [...result].sort();
}

/** true se algum papel do utilizador exige MFA (o cliente deve propor a configuração). */
export function needsMfa(principal: Pick<Principal, 'roles'>): boolean {
  return principal.roles.some((g) => requiresMfa(g.role));
}
