import { ROLE_PERMISSIONS, SCOPED_ROLES, type Permission } from '@republica/auth';
import type { Me } from '@republica/validation';

/**
 * Que secções do painel cada conta vê (pelas permissões efetivas que a API devolve em
 * `/me`). Só decide o que se mostra: cada pedido volta a ser autorizado na API.
 *
 * O conteúdo (propostas, notícias e documentos) não está aqui: é de cada organização e gere-se
 * no painel dela (3B.8c-3b).
 */
export const SECTION_PERMISSIONS = {
  organizations: ['organization:verify'],
  moderation: ['comment:moderate'],
  polls: ['poll:manage'],
  consultations: ['consultation:manage'],
  events: ['event:manage'],
  volunteering: ['volunteer:manage'],
  territory: ['territory:manage'],
  data: ['data:manage'],
  finance: ['finance:manage'],
  flags: ['feature_flag:manage'],
} as const satisfies Record<string, readonly Permission[]>;

export type Section = keyof typeof SECTION_PERMISSIONS;

/** O caminho de cada secção no painel (menu e início). */
export const SECTION_PATHS: Record<Section, string> = {
  organizations: '/organizacoes',
  moderation: '/moderacao',
  polls: '/sondagens',
  consultations: '/consultas',
  events: '/eventos',
  volunteering: '/voluntariado',
  territory: '/territorio',
  data: '/dados',
  finance: '/financas',
  flags: '/funcionalidades',
};

export const canSee = (permissions: readonly string[], section: Section) =>
  SECTION_PERMISSIONS[section].some((p) => permissions.includes(p));

/**
 * A permissão vem de um papel nacional (não só da coordenação de uma ilha ou concelho):
 * por exemplo, as comunidades da diáspora são da equipa nacional (3.3).
 */
export const isNational = (me: Pick<Me, 'roles' | 'permissions'>, permission: Permission) =>
  me.permissions.includes(permission) &&
  me.roles.some(
    (r) => !SCOPED_ROLES.includes(r.role) && ROLE_PERMISSIONS[r.role].includes(permission),
  );

/** Ilhas e concelhos onde a coordenação pode agir (null: todo o território). */
export function scopeOf(me: Pick<Me, 'roles' | 'permissions'>, permission: Permission) {
  if (isNational(me, permission)) return null;
  const scoped = me.roles.filter(
    (r) => SCOPED_ROLES.includes(r.role) && ROLE_PERMISSIONS[r.role].includes(permission),
  );
  return {
    regions: scoped.flatMap((r) => (r.scopeRegion ? [r.scopeRegion] : [])),
    municipalities: scoped.flatMap((r) => (r.scopeMunicipality ? [r.scopeMunicipality] : [])),
  };
}
