import { ROLES_REQUIRING_MFA, type Role } from '@republica/validation';
import { permissionsOfGrant, SCOPED_ROLES, type Permission } from './permissions';

/** Nível de garantia da sessão: aal2 = segundo fator (MFA) verificado nesta sessão. */
export type AssuranceLevel = 'aal1' | 'aal2';

export interface RoleGrant {
  role: Role;
  /** Âmbito territorial (só para papéis em SCOPED_ROLES). */
  scopeRegionId?: string | null;
  scopeMunicipalityId?: string | null;
  /** Organização do papel (ADR-019). Sem organização, o papel é da plataforma. */
  scopeOrganizationId?: string | null;
}

/** Quem faz o pedido, já autenticado e com os papéis lidos da BD (nunca do token). */
export interface Principal {
  userId: string;
  sessionId: string;
  aal: AssuranceLevel;
  roles: readonly RoleGrant[];
}

/** Território (e organização) do recurso, para papéis com âmbito. */
export interface ResourceScope {
  regionId?: string | null;
  municipalityId?: string | null;
  /**
   * Organização dona do recurso (ADR-019). Sem organização, o recurso é da plataforma (ou
   * de uma rota que ainda não indica a organização).
   */
  organizationId?: string | null;
}

export type AuthorizationResult =
  | { allowed: true }
  | { allowed: false; reason: 'FORBIDDEN' }
  /** A permissão existiria com MFA: o cliente deve pedir o segundo fator. */
  | { allowed: false; reason: 'MFA_REQUIRED' };

const requiresMfa = (role: Role) => ROLES_REQUIRING_MFA.includes(role);

function grantCoversScope(grant: RoleGrant, scope: ResourceScope | undefined): boolean {
  // Organização: um papel de uma organização só conta nos recursos dela, e um papel da
  // plataforma só nos da plataforma (a equipa da plataforma não entra nas organizações).
  if ((grant.scopeOrganizationId ?? null) !== (scope?.organizationId ?? null)) return false;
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
 * 4. Papéis de uma organização só contam nos recursos dela; os da plataforma, só nos da
 *    plataforma (ADR-019).
 */
export function authorize(
  principal: Principal,
  permission: Permission,
  scope?: ResourceScope,
): AuthorizationResult {
  let wouldBeAllowedWithMfa = false;

  for (const grant of principal.roles) {
    if (!permissionsOfGrant(grant).includes(permission)) continue;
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
 * Papéis da plataforma que contam nesta sessão: os administrativos só com MFA, e os de
 * âmbito só com âmbito definido (falha fechada). Usado nas permissões efetivas e nas
 * feature flags. Os papéis das organizações ficam de fora (ver `organizationRoles`).
 */
export function activeRoles(principal: Principal): Role[] {
  return activeIn(principal, null);
}

/** Papéis que contam nesta sessão dentro de uma organização (ADR-019). */
export function organizationRoles(principal: Principal, organizationId: string): Role[] {
  return activeIn(principal, organizationId);
}

function activeIn(principal: Principal, organizationId: string | null): Role[] {
  const result = new Set<Role>();
  for (const grant of principal.roles) {
    if ((grant.scopeOrganizationId ?? null) !== organizationId) continue;
    if (requiresMfa(grant.role) && principal.aal !== 'aal2') continue;
    if (SCOPED_ROLES.includes(grant.role) && !grant.scopeRegionId && !grant.scopeMunicipalityId) {
      continue;
    }
    result.add(grant.role);
  }
  return [...result];
}

/**
 * Permissões efetivas nesta sessão, na plataforma (para o cliente adaptar a UI). Ignora
 * âmbitos territoriais; os papéis das organizações ficam de fora.
 */
export function effectivePermissions(principal: Principal): Permission[] {
  return permissionsOf(activeRoles(principal));
}

/** Permissões efetivas dentro de uma organização (para o painel das organizações). */
export function organizationPermissions(
  principal: Principal,
  organizationId: string,
): Permission[] {
  return permissionsOf(organizationRoles(principal, organizationId), organizationId);
}

/** As permissões dos papéis (numa organização, as próprias dela; ver ORGANIZATION_ROLE_PERMISSIONS). */
function permissionsOf(roles: Role[], organizationId: string | null = null): Permission[] {
  const result = new Set<Permission>();
  for (const role of roles) {
    for (const p of permissionsOfGrant({ role, scopeOrganizationId: organizationId }))
      result.add(p);
  }
  return [...result].sort();
}

/** true se algum papel do utilizador exige MFA (o cliente deve propor a configuração). */
export function needsMfa(principal: Pick<Principal, 'roles'>): boolean {
  return principal.roles.some((g) => requiresMfa(g.role));
}
