import {
  authorize,
  SCOPED_ROLES,
  type Permission,
  type Principal,
  type ResourceScope,
} from '@republica/auth';
import { ApiHttpError } from '../lib/errors.ts';

/**
 * Regras editoriais do CMS, comuns a propostas, notícias e documentos.
 *
 * - Quem tem a permissão de edição (`*:edit`) lê e edita tudo (dentro do seu âmbito).
 * - O autor (com `*:create`) lê os seus conteúdos e edita-os enquanto são rascunho.
 * - Publicar e arquivar exigem permissões próprias.
 * - Quem não pode ler um conteúdo recebe 404 (não se revela que existe).
 */

export interface EditorialPermissions {
  create: Permission;
  edit: Permission;
  /** Leitura de rascunhos alheios (por defeito, a de edição). */
  readUnpublished?: Permission;
  publish: Permission;
  archive: Permission;
}

export interface ContentRef {
  authorId: string;
  status: string;
  scope?: ResourceScope | undefined;
}

export type ListScope =
  | { kind: 'all' }
  | { kind: 'own' }
  | { kind: 'scoped'; regionIds: string[]; municipalityIds: string[] };

export type EditorialPolicy = ReturnType<typeof editorialRules>;

/**
 * As regras editoriais. Com uma organização (3B.8c), só contam os papéis dessa organização
 * (a direção, os editores, os coordenadores do território e os filiados); sem ela, os da
 * plataforma (o CMS do painel da plataforma, até o conteúdo passar todo para as organizações).
 */
export function createEditorialPolicy(perms: EditorialPermissions) {
  return {
    ...editorialRules(perms, undefined),
    forOrganization: (organizationId: string) => editorialRules(perms, organizationId),
  };
}

function editorialRules(perms: EditorialPermissions, organizationId: string | undefined) {
  const readAll = perms.readUnpublished ?? perms.edit;
  const inScope = (scope?: ResourceScope): ResourceScope | undefined =>
    organizationId === undefined ? scope : { ...scope, organizationId };
  const allowed = (p: Principal, perm: Permission, scope?: ResourceScope) =>
    authorize(p, perm, inScope(scope)).allowed;

  /** Falha com MFA_REQUIRED quando a permissão existiria com o segundo fator; senão FORBIDDEN. */
  function deny(p: Principal, perm: Permission, scope?: ResourceScope): never {
    const result = authorize(p, perm, inScope(scope));
    throw new ApiHttpError(!result.allowed ? result.reason : 'FORBIDDEN');
  }

  /** Criar (papéis com âmbito: só dentro do seu território). */
  function assertCanCreate(p: Principal, scope?: ResourceScope) {
    if (!allowed(p, perms.create, scope)) deny(p, perms.create, scope);
  }

  function assertCanRead(p: Principal, c: ContentRef) {
    if (c.authorId === p.userId && allowed(p, perms.create)) return;
    if (allowed(p, readAll, c.scope) || allowed(p, perms.edit, c.scope)) return;
    throw new ApiHttpError('NOT_FOUND');
  }

  function assertCanEdit(p: Principal, c: ContentRef) {
    assertCanRead(p, c);
    if (allowed(p, perms.edit, c.scope)) return;
    if (c.authorId === p.userId && c.status === 'draft' && allowed(p, perms.create)) return;
    deny(p, perms.edit, c.scope);
  }

  /**
   * Mudança de estado. `kind` classifica a transição:
   * - 'review': rascunho ↔ revisão (autor ou editor);
   * - 'publish': tornar público ou avançar num estado público;
   * - 'archive': arquivar ou recuperar do arquivo.
   */
  function assertCanTransition(
    p: Principal,
    c: ContentRef,
    kind: 'review' | 'publish' | 'archive',
  ) {
    assertCanRead(p, c);
    if (kind === 'review') {
      if (allowed(p, perms.edit, c.scope)) return;
      if (c.authorId === p.userId && allowed(p, perms.create)) return;
      deny(p, perms.edit, c.scope);
    }
    const perm = kind === 'publish' ? perms.publish : perms.archive;
    if (!allowed(p, perm, c.scope)) deny(p, perm, c.scope);
  }

  /**
   * Que conteúdos alheios aparecem na listagem: todos, só os do território dos
   * papéis com âmbito (ilha/concelho), ou nenhum (só os próprios).
   */
  function listScope(p: Principal): ListScope {
    const regionIds: string[] = [];
    const municipalityIds: string[] = [];
    for (const grant of p.roles) {
      const single: Principal = { ...p, roles: [grant] };
      // Um papel com território conta no seu território (com organização, o recurso tem âmbito).
      const own =
        organizationId === undefined
          ? undefined
          : {
              regionId: grant.scopeRegionId ?? null,
              municipalityId: grant.scopeMunicipalityId ?? null,
            };
      if (!allowed(single, readAll, own) && !allowed(single, perms.edit, own)) continue;
      if (!SCOPED_ROLES.includes(grant.role)) return { kind: 'all' };
      if (grant.scopeRegionId) regionIds.push(grant.scopeRegionId);
      if (grant.scopeMunicipalityId) municipalityIds.push(grant.scopeMunicipalityId);
    }
    return regionIds.length + municipalityIds.length > 0
      ? { kind: 'scoped', regionIds, municipalityIds }
      : { kind: 'own' };
  }

  return { listScope, assertCanCreate, assertCanRead, assertCanEdit, assertCanTransition };
}

/** Campos obrigatórios para publicar: devolve VALIDATION_ERROR com cada campo em falta. */
export function assertPublishable(fields: Record<string, string | null | undefined>) {
  const missing = Object.entries(fields)
    .filter(([, value]) => !value || value.trim().length === 0)
    .map(([path]) => ({ path, issue: 'required_for_publication' }));
  if (missing.length > 0) throw new ApiHttpError('VALIDATION_ERROR', missing);
}
