import type { Permission } from '@republica/auth';

/**
 * Que secções do painel cada conta vê (pelas permissões efetivas que a API devolve em
 * `/me`). Só decide o que se mostra: cada pedido volta a ser autorizado na API.
 */
export const SECTION_PERMISSIONS = {
  proposals: ['proposal:create', 'proposal:edit', 'proposal:publish'],
  posts: ['post:create', 'post:edit', 'post:publish'],
  documents: ['document:create', 'document:edit', 'document:publish'],
  members: ['member:manage'],
  moderation: ['comment:moderate'],
  polls: ['poll:manage'],
  consultations: ['consultation:manage'],
  events: ['event:manage'],
  volunteering: ['volunteer:manage'],
  data: ['data:manage'],
  finance: ['finance:manage'],
  flags: ['feature_flag:manage'],
} as const satisfies Record<string, readonly Permission[]>;

export type Section = keyof typeof SECTION_PERMISSIONS;

export const canSee = (permissions: readonly string[], section: Section) =>
  SECTION_PERMISSIONS[section].some((p) => permissions.includes(p));
