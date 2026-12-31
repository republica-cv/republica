import { authorize, type Permission, type Principal } from '@republica/auth';
import type { Database } from '@republica/database';
import { slugSchema } from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { ApiHttpError } from '../lib/errors.ts';
import { requirePrincipal } from '../plugins/access-policy.ts';
import type { EditorialPolicy } from './policy.ts';

/**
 * De quem é o conteúdo que uma rota do CMS gere (ADR-019, 3B.8c): as propostas, as notícias e
 * os documentos são sempre de uma organização, e geridos só no painel dela
 * (`/console/organizations/:slug/cms/...`): a direção, os editores e, nas propostas, os
 * filiados. A equipa da plataforma não edita o conteúdo de ninguém (3B.8c-3b).
 */
export interface ContentContext {
  organizationId: string;
  /** Estado da organização: só as verificadas mudam. */
  status: string;
  /** As regras editoriais com os papéis da organização. */
  policy: EditorialPolicy;
}

/** Os parâmetros das rotas: o slug da organização e os do conteúdo. */
export const withSlug = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema.extend({ slug: slugSchema });

/**
 * A organização do pedido, se a conta pode trabalhar nela com `permission`. Cada papel conta no
 * seu território (a coordenação de uma ilha ou de um concelho só lá; as regras editoriais
 * decidem depois cada conteúdo). Sem papel na organização: 404 (não se revela nada); com papel
 * mas sem o segundo fator: MFA_REQUIRED; sem a permissão: FORBIDDEN.
 */
async function contentOwner(db: Database, p: Principal, slug: string, permission: Permission) {
  const org = await db.organization.findUnique({
    where: { slug },
    select: { id: true, status: true },
  });
  if (!org) throw new ApiHttpError('NOT_FOUND');
  const results = p.roles.map((grant) =>
    authorize({ ...p, roles: [grant] }, permission, {
      organizationId: org.id,
      regionId: grant.scopeRegionId ?? null,
      municipalityId: grant.scopeMunicipalityId ?? null,
    }),
  );
  if (results.some((r) => r.allowed)) return { organizationId: org.id, status: org.status };
  if (!p.roles.some((g) => g.scopeOrganizationId === org.id)) throw new ApiHttpError('NOT_FOUND');
  throw new ApiHttpError(
    results.some((r) => !r.allowed && r.reason === 'MFA_REQUIRED') ? 'MFA_REQUIRED' : 'FORBIDDEN',
  );
}

/**
 * As rotas de um tipo de conteúdo no painel das organizações. Cada pedido dá o seu contexto:
 * a organização (404 sem papel nela; sem o segundo fator, MFA_REQUIRED) e as regras
 * editoriais com os papéis dela.
 */
export function contentSurface(
  db: Database,
  policy: { forOrganization(id: string): EditorialPolicy },
  permission: Permission,
  resource: 'proposals' | 'posts' | 'documents',
) {
  return {
    base: `/console/organizations/:slug/cms/${resource}`,
    access: 'authenticated' as const,
    context: async (request: FastifyRequest): Promise<ContentContext> => {
      const { organizationId, status } = await contentOwner(
        db,
        requirePrincipal(request),
        (request.params as { slug?: string }).slug ?? '',
        permission,
      );
      return { organizationId, status, policy: policy.forOrganization(organizationId) };
    },
  };
}
